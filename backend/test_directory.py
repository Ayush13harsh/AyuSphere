import asyncio
import unittest

import httpx
from app.services.maps_service import DirectoryUnavailable, MapsService, listed_phone


class DirectoryTests(unittest.TestCase):
    def test_facility_without_contact_and_zero_coordinate(self):
        async def run():
            def handle(request):
                return httpx.Response(200, json={"elements": [
                    {"type": "node", "id": 1, "lat": 0, "lon": 0.01, "tags": {"name": "Example Hospital"}},
                    {"type": "way", "id": 2, "center": {"lat": 25, "lon": 0}, "tags": {"name": "Far Hospital"}},
                ]})
            async with httpx.AsyncClient(transport=httpx.MockTransport(handle)) as client:
                rows = await MapsService.osm_results(client, 0, 0, 15000, None)
            results = MapsService.nearest(rows, 0, 0, 15000)
            self.assertEqual([r["name"] for r in results], ["Example Hospital"])
            self.assertIsNone(results[0]["phone"])
            self.assertIsNone(results[0]["rating"])
            self.assertEqual(results[0]["distance"], "1.1 km")
        asyncio.run(run())

    def test_provider_failure_is_not_a_successful_empty_search(self):
        async def run():
            def handle(request):
                return httpx.Response(200, json={"remark": "timeout", "elements": []})
            async with httpx.AsyncClient(transport=httpx.MockTransport(handle)) as client:
                with self.assertRaises(DirectoryUnavailable):
                    await MapsService.osm_results(client, 0, 0, 15000, None)
        asyncio.run(run())

    def test_busy_server_falls_back_to_next_mirror(self):
        async def run():
            seen = []
            def handle(request):
                seen.append(request.url.host)
                if len(seen) == 1:
                    return httpx.Response(429, text="Too many requests")
                return httpx.Response(200, json={"elements": [
                    {"type": "node", "id": 1, "lat": 0, "lon": 0.01, "tags": {"name": "Mirror Hospital"}},
                ]})
            async with httpx.AsyncClient(transport=httpx.MockTransport(handle)) as client:
                rows = await MapsService.osm_results(client, 0, 0, 15000, None)
            self.assertEqual([r["name"] for r in rows], ["Mirror Hospital"])
            self.assertEqual(len(seen), 2)
        asyncio.run(run())

    def test_nominatim_and_photon_fallbacks_parse_listings(self):
        async def run():
            def handle(request):
                if request.url.host == "nominatim.openstreetmap.org":
                    return httpx.Response(200, json=[
                        {"category": "amenity", "type": "hospital", "name": "City Hospital", "lat": "0.0", "lon": "0.01",
                         "osm_type": "way", "osm_id": 7, "display_name": "City Hospital, Main Road, Town, State",
                         "extratags": {"phone": "+91 11 2345 6789"}},
                        {"category": "shop", "type": "chemist", "name": "Not A Hospital", "lat": "0", "lon": "0"},
                    ])
                return httpx.Response(200, json={"type": "FeatureCollection", "features": [
                    {"geometry": {"coordinates": [0.02, 0.0]}, "properties": {"name": "Photon Clinic", "osm_type": "N", "osm_id": 9, "city": "Town"}},
                ]})
            async with httpx.AsyncClient(transport=httpx.MockTransport(handle)) as client:
                nominatim = await MapsService.nominatim_results(client, 0, 0, 15000, None)
                photon = await MapsService.photon_results(client, 0, 0, 15000, None)
            self.assertEqual([r["name"] for r in nominatim], ["City Hospital"])
            self.assertEqual(nominatim[0]["phone"], "+911123456789")
            self.assertEqual([r["name"] for r in photon], ["Photon Clinic"])
            self.assertIsNone(photon[0]["phone"])
        asyncio.run(run())

    def test_busy_overpass_uses_next_directory(self):
        async def run():
            service = MapsService()
            async def busy(*args):
                raise DirectoryUnavailable()
            async def listed(client, lat, lng, radius, specialty):
                return [{"name": "Fallback Hospital", "lat": 0, "lng": 0.01, "place_id": "osm:node:1", "phone": None, "rating": None}]
            service.osm_results = busy
            service.nominatim_results = listed
            rows = await service.get_nearby_hospitals(0, 0)
            self.assertEqual([r["name"] for r in rows], ["Fallback Hospital"])
            service.nominatim_results = busy
            service.photon_results = busy
            with self.assertRaises(DirectoryUnavailable):
                await service.get_nearby_hospitals(0, 0)
        asyncio.run(run())

    def test_phone_normalisation_uses_directory_data_only(self):
        self.assertEqual(listed_phone("+91 (11) 2345-6789"), "+911123456789")
        for text in (None, "", "Emergency 108 / 112", "Unknown", "112"):
            self.assertIsNone(listed_phone(text))
