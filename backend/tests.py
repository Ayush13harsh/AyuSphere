"""Exercise account and alert contracts against a disposable local MongoDB."""
import os
from uuid import uuid4

import httpx
import pytest

from app.api import auth
from app.core.config import settings
from app.core.limiter import limiter
from app.db.mongodb import db
from app.main import app
from app.services.sms_service import sms_service


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.fixture
async def local_service(monkeypatch):
    name = "ayu_regression_" + uuid4().hex
    monkeypatch.setattr(settings, "DB_NAME", name)
    port = int(os.getenv("AYUSPHERE_TEST_MONGO_PORT", 27017))
    monkeypatch.setattr(settings, "MONGODB_URL", f"mongodb://127.0.0.1:{port}")
    codes = {}

    async def capture(email, code, purpose):
        codes[purpose] = code
        return True

    monkeypatch.setattr(auth, "send_otp_email", capture)
    limiter.reset()
    await db.connect()
    try:
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://localhost") as client:
            yield client, codes
    finally:
        await db.client.drop_database(name)
        await db.disconnect()


@pytest.mark.anyio
async def test_account_and_alert_lifecycle(local_service, monkeypatch):
    from collections import Counter
    client, codes = local_service
    creds = {"email": "ayu-fixture@example.com", "password": "UnitPass123"}
    start = "/api/v1/auth/"
    assert (await client.get("/health")).json()["storage"] == "mongodb"
    assert (await client.post(start + "signup", json={**creds, "password":"weak"})).status_code == 422
    assert (await client.post(start + "signup", json=creds)).status_code == 200
    duplicate = await client.post(start + "signup", json=creds)
    assert duplicate.status_code == 429
    verified = await client.post(start + "verify-signup", json={**creds, "otp":codes["signup"]})
    assert verified.status_code == 201
    assert (await client.post(start + "verify-signup", json={**creds, "otp":codes["signup"]})).status_code == 400
    headers = {"Authorization":"Bearer " + verified.json()["access_token"]}
    point = {"lat":0, "lng":0, "request_id":str(uuid4())}
    assert (await client.post("/api/v1/sos/trigger", headers=headers, json=point)).status_code == 409
    entry = {"name":"Fixture", "phone":"+12025550100"}
    assert (await client.post("/api/v1/contacts/", headers=headers, json=entry)).is_success
    monkeypatch.setattr(sms_service, "configured", lambda: False)
    assert (await client.post("/api/v1/sos/trigger", headers=headers, json=point)).status_code == 503
    calls = []
    async def send(phones, body):
        calls.append(len(phones))
        return Counter(accepted=len(phones))
    monkeypatch.setattr(sms_service, "configured", lambda: True)
    monkeypatch.setattr(sms_service, "send", send)
    for _ in range(2):
        receipt = await client.post("/api/v1/sos/trigger", headers=headers, json=point)
        assert receipt.json()["accepted_count"] == 1
    assert calls == [1]
    history = (await client.get("/api/v1/sos/incidents", headers=headers)).json()
    assert len(history) == 1 and "lat" not in history[0]
    assert (await client.post(start + "forgot-password", json={"email":creds["email"]})).is_success
    new = { "email":creds["email"], "new_password":"DifferentPass12", "otp":codes["reset_password"] }
    assert (await client.post(start + "reset-password", json=new)).is_success
    assert (await client.get(start + "me", headers=headers)).status_code == 401
    assert (await client.post(start + "refresh", headers={"Authorization":"Bearer "+verified.json()["refresh_token"]})).status_code == 401


@pytest.mark.anyio
async def test_no_email_acceptance(local_service, monkeypatch):
    client, _ = local_service
    async def unavailable(*args):
        return False
    monkeypatch.setattr(auth, "send_otp_email", unavailable)
    r = await client.post("/api/v1/auth/signup", json={"email":"nobody@example.com","password":"UnitPass123"})
    assert r.status_code == 503
    assert await db.db.users_otp.count_documents({}) == 0


@pytest.mark.anyio
async def test_email_case_and_login_lockout(local_service):
    client, codes = local_service
    start = "/api/v1/auth/"
    creds = {"email": "Mixed.Case@Example.com", "password": "UnitPass123"}
    assert (await client.post(start + "signup", json=creds)).status_code == 200
    assert (await client.post(start + "verify-signup", json={**creds, "otp": codes["signup"]})).status_code == 201
    good = {"username": "mixed.case@example.com", "password": "UnitPass123"}
    assert (await client.post(start + "login", data=good)).status_code == 200
    limiter.reset()
    for _ in range(auth.MAX_FAILED_LOGINS):
        assert (await client.post(start + "login", data={**good, "password": "WrongPass123"})).status_code == 401
    locked = await client.post(start + "login", data=good)
    assert locked.status_code == 429
    # A password reset unlocks the account.
    assert (await client.post(start + "forgot-password", json={"email": "MIXED.case@example.com"})).is_success
    reset = {"email": "mixed.case@example.com", "new_password": "AnotherPass12", "otp": codes["reset_password"]}
    assert (await client.post(start + "reset-password", json=reset)).is_success
    assert (await client.post(start + "login", data={**good, "password": "AnotherPass12"})).status_code == 200
