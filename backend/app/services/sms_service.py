import asyncio
import re
from collections import Counter

import httpx

from app.core.config import settings


MAX_CONCURRENT_SENDS = 10
SMS_TIMEOUT_SECONDS = 5
ACCEPTED_STATES = {"accepted", "scheduled", "queued", "sending", "sent", "delivered", "read"}
FAILED_STATES = {"failed", "undelivered", "canceled"}


class SMSService:
    def configured(self):
        return bool(
            re.fullmatch(r"AC[0-9a-fA-F]{32}", settings.TWILIO_ACCOUNT_SID)
            and settings.TWILIO_AUTH_TOKEN.strip()
            and re.fullmatch(r"\+[1-9][0-9]{7,14}", settings.TWILIO_PHONE_NUMBER)
        )

    def client(self):
        return httpx.AsyncClient(
            auth=(settings.TWILIO_ACCOUNT_SID, settings.TWILIO_AUTH_TOKEN),
            timeout=httpx.Timeout(SMS_TIMEOUT_SECONDS, connect=3.0),
            limits=httpx.Limits(max_connections=MAX_CONCURRENT_SENDS),
            follow_redirects=False,
            trust_env=False,
        )

    async def submit(self, client, phone, body):
        url = f"https://api.twilio.com/2010-04-01/Accounts/{settings.TWILIO_ACCOUNT_SID}/Messages.json"
        try:
            # A lost response can follow a successful submission. Never retry a POST here.
            async with asyncio.timeout(SMS_TIMEOUT_SECONDS):
                response = await client.post(url, data={"To": phone, "From": settings.TWILIO_PHONE_NUMBER, "Body": body})
        except (TimeoutError, httpx.RequestError):
            return "unknown"
        if 400 <= response.status_code < 500 and response.status_code != 408:
            return "failed"
        if response.status_code != 201:
            return "unknown"
        try:
            result = response.json()
        except (ValueError, UnicodeError):
            return "unknown"
        if not isinstance(result, dict) or not isinstance(result.get("status"), str):
            return "unknown"
        if result["status"] in FAILED_STATES:
            return "failed"
        sid = result.get("sid")
        if isinstance(sid, str) and re.fullmatch(r"SM[0-9a-fA-F]{32}", sid) and result["status"] in ACCEPTED_STATES:
            return "accepted"
        return "unknown"

    async def send(self, phones, body):
        counts = Counter()
        async with self.client() as client:
            for start in range(0, len(phones), MAX_CONCURRENT_SENDS):
                batch = phones[start:start + MAX_CONCURRENT_SENDS]
                counts.update(await asyncio.gather(*(self.submit(client, phone, body) for phone in batch)))
        return counts


sms_service = SMSService()
