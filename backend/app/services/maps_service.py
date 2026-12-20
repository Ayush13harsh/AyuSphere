"""Nearby facilities supplied by live directories. Missing contact details stay missing."""
import asyncio
import logging
import math
import re

import httpx

from app.core.config import settings


logger = logging.getLogger(__name__)


class DirectoryUnavailable(Exception):
    """A directory failed to answer; this is different from an empty search result."""


def haversine(lat1, lon1, lat2, lon2):
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    a = math.sin(dlat / 2) ** 2 + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlon / 2) ** 2
    return 6371 * 2 * math.asin(min(1, math.sqrt(a)))


def listed_phone(raw):
    if not isinstance(raw, str) or not re.fullmatch(r"[+\d(). -]+", raw, re.ASCII):
        return None
    digits = re.sub(r"[(). -]", "", raw)
    return digits if re.fullmatch(r"\+?\d{7,15}", digits, re.ASCII) else None


def coordinates(lat, lng):
    try:
        point = (float(lat), float(lng))
    except (ValueError, TypeError):
        return None
    return point if -90 <= point[0] <= 90 and -180 <= point[1] <= 180 else None


# Few OpenStreetMap entries list a speciality, so a department search ranks the facilities
# that name it first and still shows every nearby hospital and clinic.
SPECIALTY_TERMS = {
    "dermatology": ("dermatolog", "skin"), "ophthalmology": ("ophthalmolog", r"eyes?\b", "netra", "vision"),
    "dentist": ("dent", "tooth"), "ent": (r"e\.?n\.?t\b", "otolaryngolog", r"ear\b"),
    "orthopedics": ("orthop", "bone", "joint"), "gastroenterology": ("gastro", "digest"),
    "neurology": ("neuro",), "cardiology": ("cardi", "heart"), "pulmonology": ("pulmon", "chest", "lung"),
    "gynecology": ("gyn", "matern", "women"), "pediatrics": ("paediat", "pediat", "child"),
}
GENERAL = {"", "hospital", "general physician", "general practice", "general"}


def specialty_match(specialty, name, tags):
    key = (specialty or "").strip().casefold()
    if key in GENERAL:
        return False
    text = " ".join((name, tags.get("healthcare:speciality", ""), tags.get("description", ""))).casefold()
    terms = SPECIALTY_TERMS.get(key, (re.escape(key),))
    return any(re.search(r"\b" + term, text) for term in terms)


OVERPASS_MIRRORS = (
    "https://overpass-api.de/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
)


OVERPASS_BUDGET = 20  # seconds across all Overpass servers, so the fallbacks still fit the request


def bounding_box(lat, lng, radius):
    dlat = radius / 111_320
    dlng = radius / (111_320 * max(math.cos(math.radians(lat)), 0.01))
    return lat - dlat, lng - dlng, lat + dlat, lng + dlng


class MapsService:
    async def get_nearby_hospitals(self, lat, lng, radius=15000, specialty=None):
        headers = {"User-Agent": "AyuSphere/2 (https://ayu-sphere-jade.vercel.app/privacy)"}
        async with httpx.AsyncClient(timeout=httpx.Timeout(20, connect=4), headers=headers) as client:
            if settings.GOOGLE_MAPS_API_KEY and not settings.GOOGLE_MAPS_API_KEY.startswith(("ADD_", "your_")):
                try:
                    rows = await self.google_results(client, lat, lng, radius, specialty)
                except (httpx.HTTPError, ValueError, DirectoryUnavailable):
                    logger.warning("Google facility search unavailable; trying OpenStreetMap")
                else:
                    return self.nearest(rows, lat, lng, radius)

            # OpenStreetMap first through Overpass (best detail), then Nominatim and Photon,
            # which answer from the same map data when every Overpass server is busy.
            sources = (
                lambda: asyncio.wait_for(self.osm_results(client, lat, lng, radius, specialty), OVERPASS_BUDGET),
                lambda: self.nominatim_results(client, lat, lng, radius, specialty),
                lambda: self.photon_results(client, lat, lng, radius, specialty),
            )
            for source in sources:
                try:
                    rows = await source()
                except (httpx.HTTPError, ValueError, DirectoryUnavailable, asyncio.TimeoutError):
                    continue
                return self.nearest(rows, lat, lng, radius)
            raise DirectoryUnavailable()

    @staticmethod
    def nearest(rows, lat, lng, radius):
        ranked = []
        for row in rows:
            point = coordinates(row.get("lat"), row.get("lng"))
            if not point or not row.get("name"):
                continue
            distance = haversine(lat, lng, *point)
            if distance * 1000 <= radius:
                row.update(lat=point[0], lng=point[1], distance=f"{distance:.1f} km")
                ranked.append((not row.get("specialty_match", False), distance, row))
        ranked.sort(key=lambda item: item[:2])
        return [row for *_, row in ranked[:15]]

    @staticmethod
    async def google_results(client, lat, lng, radius, specialty):
        params = {"location": f"{lat},{lng}", "radius": radius, "type": "hospital", "key": settings.GOOGLE_MAPS_API_KEY}
        if specialty:
            params["keyword"] = specialty
        response = await client.get("https://maps.googleapis.com/maps/api/place/nearbysearch/json", params=params)
        response.raise_for_status()
        payload = response.json()
        if payload.get("status") not in {"OK", "ZERO_RESULTS"}:
            raise DirectoryUnavailable()
        rows = []
        for place in payload.get("results", []):
            loc = place.get("geometry", {}).get("location", {})
            rows.append({
                "name": place.get("name"), "address": place.get("vicinity"),
                "lat": loc.get("lat"), "lng": loc.get("lng"), "place_id": place.get("place_id"),
                "phone": listed_phone(place.get("formatted_phone_number")), "rating": place.get("rating"),
                "source": "Google Places",
            })
        return rows

    @staticmethod
    async def osm_results(client, lat, lng, radius, specialty):
        # Only numeric coordinates/radius enter the Overpass query. Match optional specialty locally.
        area = f"(around:{int(radius)},{lat:.5f},{lng:.5f})"
        query = f'[out:json][timeout:15];(nwr["amenity"~"^(hospital|clinic)$"]{area};nwr["healthcare"~"^(hospital|clinic)$"]{area};);out center;'
        payload = None
        # Public Overpass servers are often busy; try the next one rather than failing the search.
        for url in OVERPASS_MIRRORS:
            try:
                response = await client.post(url, data={"data": query}, timeout=httpx.Timeout(9, connect=3))
                response.raise_for_status()
                candidate = response.json()
            except (httpx.HTTPError, ValueError):
                logger.warning("Overpass server busy or unreachable: %s", url)
                continue
            if candidate.get("remark") or not isinstance(candidate.get("elements"), list):
                logger.warning("Overpass server returned no usable result: %s", url)
                continue
            payload = candidate
            break
        if payload is None:
            raise DirectoryUnavailable()
        rows = []
        for entry in payload["elements"]:
            tags = entry.get("tags", {})
            name = tags.get("name") or tags.get("name:en")
            if not name:
                continue
            loc = entry.get("center", entry)
            address = tags.get("addr:full") or ", ".join(filter(None, (tags.get("addr:housenumber"), tags.get("addr:street"), tags.get("addr:city"))))
            rows.append({
                "name": name, "address": address or None, "lat": loc.get("lat"), "lng": loc.get("lon"),
                "phone": listed_phone(tags.get("contact:phone") or tags.get("phone")), "rating": None,
                "source": "OpenStreetMap", "place_id": f"osm:{entry.get('type')}:{entry.get('id')}",
                "specialty_match": specialty_match(specialty, name, tags),
            })
        return rows


    @staticmethod
    async def nominatim_results(client, lat, lng, radius, specialty):
        south, west, north, east = bounding_box(lat, lng, radius)
        rows = []
        for phrase in ("hospital", "clinic"):
            response = await client.get("https://nominatim.openstreetmap.org/search", params={
                "q": phrase, "format": "jsonv2", "limit": 40, "bounded": 1, "extratags": 1,
                "viewbox": f"{west:.5f},{north:.5f},{east:.5f},{south:.5f}",
            }, timeout=httpx.Timeout(8, connect=3))
            response.raise_for_status()
            places = response.json()
            if not isinstance(places, list):
                raise DirectoryUnavailable()
            for place in places:
                if place.get("category") not in {"amenity", "healthcare"} or place.get("type") not in {"hospital", "clinic"}:
                    continue
                tags = place.get("extratags") or {}
                name = place.get("name") or (place.get("display_name") or "").split(",")[0]
                if not name:
                    continue
                rows.append({
                    "name": name, "address": ", ".join((place.get("display_name") or "").split(", ")[1:4]) or None,
                    "lat": place.get("lat"), "lng": place.get("lon"),
                    "phone": listed_phone(tags.get("contact:phone") or tags.get("phone")), "rating": None,
                    "source": "OpenStreetMap", "place_id": f"osm:{place.get('osm_type')}:{place.get('osm_id')}",
                    "specialty_match": specialty_match(specialty, name, tags),
                })
        return MapsService.unique(rows)

    @staticmethod
    async def photon_results(client, lat, lng, radius, specialty):
        south, west, north, east = bounding_box(lat, lng, radius)
        rows = []
        for phrase, tag in (("hospital", "amenity:hospital"), ("clinic", "amenity:clinic")):
            response = await client.get("https://photon.komoot.io/api/", params={
                "q": phrase, "osm_tag": tag, "limit": 40, "lang": "en",
                "bbox": f"{west:.5f},{south:.5f},{east:.5f},{north:.5f}", "lat": f"{lat:.5f}", "lon": f"{lng:.5f}",
            }, timeout=httpx.Timeout(8, connect=3))
            response.raise_for_status()
            features = response.json().get("features")
            if not isinstance(features, list):
                raise DirectoryUnavailable()
            for feature in features:
                props = feature.get("properties") or {}
                coords = (feature.get("geometry") or {}).get("coordinates") or []
                if not props.get("name") or len(coords) != 2:
                    continue
                address = ", ".join(filter(None, (props.get("street"), props.get("district"), props.get("city"))))
                rows.append({
                    "name": props["name"], "address": address or None, "lat": coords[1], "lng": coords[0],
                    "phone": None, "rating": None, "source": "OpenStreetMap",
                    "place_id": f"osm:{props.get('osm_type')}:{props.get('osm_id')}",
                    "specialty_match": specialty_match(specialty, props["name"], {}),
                })
        return MapsService.unique(rows)

    @staticmethod
    def unique(rows):
        seen, out = set(), []
        for row in rows:
            if row["place_id"] in seen:
                continue
            seen.add(row["place_id"])
            out.append(row)
        return out


maps_service = MapsService()
