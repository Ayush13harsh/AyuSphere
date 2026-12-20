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

    def test_phone_normalisation_uses_directory_data_only(self):
        self.assertEqual(listed_phone("+91 (11) 2345-6789"), "+911123456789")
        for text in (None, "", "Emergency 108 / 112", "Unknown", "112"):
            self.assertIsNone(listed_phone(text))
