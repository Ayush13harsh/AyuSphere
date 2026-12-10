import hashlib
import re
from datetime import datetime, timedelta, timezone

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Request
from pymongo.errors import DuplicateKeyError

from app.api.auth import get_current_user
from app.api.contacts import MAX_CONTACTS
from app.core.limiter import limiter
from app.db.mongodb import db
from app.models.models import SOSRequest, contact_number
from app.services.sms_service import sms_service


router = APIRouter()
COUNTS = ("accepted_count", "failed_count", "unknown_count", "total_count")
HISTORY_FIELDS = dict.fromkeys(("timestamp", "status", *COUNTS), 1)
STALE_AFTER = timedelta(minutes=2)
COOLDOWN = timedelta(minutes=1)


def public_incident(row):
    # Records written before provider acknowledgements were tracked have no known outcome.
    state = row.get("status", "unknown")
    if state not in {"accepted", "partial", "failed", "unknown", "pending"}:
        state = "unknown"
    timestamp = row.get("timestamp")
    if isinstance(timestamp, datetime) and timestamp.tzinfo is None:
        timestamp = timestamp.replace(tzinfo=timezone.utc)
    if state == "pending" and (not isinstance(timestamp, datetime) or timestamp + STALE_AFTER < datetime.now(timezone.utc)):
        state = "unknown"
        row = {**row, "unknown_count": row.get("total_count")}
    result = {"id": str(row["_id"]), "timestamp": timestamp, "status": state}
    result.update({key: row[key] for key in COUNTS if isinstance(row.get(key), int)})
    return result


def receipt(row):
    result = public_incident(row)
    state = result["status"]
    if state in {"accepted", "partial"}:
        result["message"] = f"The SMS provider accepted {result['accepted_count']} of {result['total_count']} messages."
    elif state == "pending":
        result["message"] = "The submission is being processed. Check alert history."
    elif state == "failed":
        result["message"] = "No contact messages were accepted. Call your contacts directly."
    else:
        result["message"] = "SMS provider acceptance is unconfirmed. Call your contacts directly."
    return result


async def recipients(user_id):
    rows = await db.db.contacts.find({"user_id": user_id}, {"phone": 1}).limit(MAX_CONTACTS + 1).to_list(length=MAX_CONTACTS + 1)
    if not rows:
        raise HTTPException(409, "Save an emergency contact before sending a location alert.")
    if len(rows) > MAX_CONTACTS:
        raise HTTPException(409, f"Review your saved contacts. A single alert supports up to {MAX_CONTACTS} contacts.")
    phones = {}
    invalid = 0
    for row in rows:
        value = row.get("phone")
        try:
            if not isinstance(value, str) or len(value) > 32:
                raise ValueError
            number = contact_number(re.sub(r"[ ()\t.\-]", "", value))
        except ValueError:
            invalid += 1
            continue
        phones[number] = None
    if not phones:
        raise HTTPException(409, "Update your saved contacts with valid phone numbers before sending an alert.")
    return list(phones), invalid


@router.get("/incidents")
async def incident_history(current_user: dict = Depends(get_current_user)):
    cursor = db.db.incidents.find({"user_id": current_user["user_id"]}, HISTORY_FIELDS).sort("timestamp", -1).limit(50)
    return [public_incident(row) for row in await cursor.to_list(length=50)]


@router.post("/trigger")
@limiter.limit("5/minute")
async def trigger_sos(request: Request, location: SOSRequest, current_user: dict = Depends(get_current_user)):
    user_id = current_user["user_id"]
    now = datetime.now(timezone.utc)
    key = str(location.request_id) if location.request_id else f"minute-{int(now.timestamp()) // 60}"
    incident_id = hashlib.sha256(f"{user_id}:{key}".encode()).hexdigest()
    query = {"_id": incident_id, "user_id": user_id}
    existing = await db.db.incidents.find_one(query, HISTORY_FIELDS)
    if existing:
        return receipt(existing)
    phones, invalid = await recipients(user_id)
    if not sms_service.configured():
        raise HTTPException(503, "Contact SMS is unavailable. Call your contacts directly.")
    profile = await db.db.profiles.find_one({"user_id": user_id}, {"name": 1})
    name = " ".join(((profile or {}).get("name") or "").split())[:60] or "An AyuSphere user"
    body = (
        f"AyuSphere contact alert: {name} requested help and shared their location with you. "
        f"Location at {now:%Y-%m-%d %H:%M UTC}: https://www.google.com/maps?q={location.lat:.6f},{location.lng:.6f}"
    )
    # Commit a durable reservation before contacting the provider. Replays never resubmit it.
    row = {**query, "timestamp": now, "status": "pending", "total_count": len(phones) + invalid}
    try:
        await db.db.incidents.insert_one(row)
    except DuplicateKeyError:
        existing = await db.db.incidents.find_one(query, HISTORY_FIELDS)
        if existing:
            return receipt(existing)
        raise HTTPException(409, "This alert changed concurrently. Check your alert history.") from None

    owner = {"_id": ObjectId(user_id), "deleting": {"$ne": True}, "$or": [
        {"next_alert_at": {"$exists": False}}, {"next_alert_at": {"$lte": now}},
    ]}
    gate = await db.db.users.update_one(owner, {"$set": {"next_alert_at": now + COOLDOWN}})
    if not gate.matched_count:
        await db.db.incidents.delete_one(query)
        raise HTTPException(429, "Please wait one minute between alerts. Call your contacts directly.", headers={"Retry-After": "60"})

    counts = await sms_service.send(phones, body)
    counts["failed"] += invalid
    if counts["accepted"] == row["total_count"]:
        state = "accepted"
    elif counts["accepted"]:
        state = "partial"
    elif counts["unknown"]:
        state = "unknown"
    else:
        state = "failed"
    outcome = {"status": state, **{f"{label}_count": counts[label] for label in ("accepted", "failed", "unknown")}}
    await db.db.incidents.update_one(query, {"$set": outcome})
    return receipt({**row, **outcome})
