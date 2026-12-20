"""Nearby facilities supplied by live directories. Missing contact details stay missing."""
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

            try:
                rows = await self.osm_results(client, lat, lng, radius, specialty)
            except (httpx.HTTPError, ValueError) as exc:
                raise DirectoryUnavailable() from exc
            return self.nearest(rows, lat, lng, radius)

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
                response = await client.post(url, data={"data": query})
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


maps_service = MapsService()
