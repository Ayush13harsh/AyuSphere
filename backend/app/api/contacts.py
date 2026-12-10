from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError
from app.api.auth import get_current_user
from app.db.mongodb import db
from app.models.models import ContactCreate


router = APIRouter()
MAX_CONTACTS = 50


def public_contact(row):
    return {"_id": str(row["_id"]), "name": row["name"], "phone": row["phone"], "relationship": row.get("relationship", "other")}


def owned(user, contact_id):
    if not ObjectId.is_valid(contact_id):
        raise HTTPException(404, "Contact not found")
    return {"_id": ObjectId(contact_id), "user_id": user["user_id"]}


async def check_existing(user_id, phone, exclude=None):
    values = [phone]
    if phone.startswith("+91") and len(phone) == 13:
        values.append(phone[3:])
    query = {"user_id": user_id, "phone": {"$in": values}}
    if exclude is not None:
        query["_id"] = {"$ne": exclude}
    if await db.db.contacts.find_one(query, {"_id": 1}):
        raise HTTPException(409, "This phone number is already saved.")


@router.get("/")
async def get_contacts(current_user: dict = Depends(get_current_user)):
    rows = await db.db.contacts.find({"user_id": current_user["user_id"]}).sort("_id", 1).to_list(length=None)
    return [public_contact(row) for row in rows]


@router.post("/")
async def add_contact(contact: ContactCreate, current_user: dict = Depends(get_current_user)):
    user_id = current_user["user_id"]
    await check_existing(user_id, contact.phone)
    if await db.db.contacts.count_documents({"user_id": user_id}, limit=MAX_CONTACTS) >= MAX_CONTACTS:
        raise HTTPException(409, f"You can save up to {MAX_CONTACTS} contacts.")
    row = {**contact.model_dump(), "user_id": user_id, "canonical_phone": contact.phone}
    try:
        result = await db.db.contacts.insert_one(row)
    except DuplicateKeyError:
        raise HTTPException(409, "This phone number is already saved.") from None
    row["_id"] = result.inserted_id
    return public_contact(row)


@router.put("/{contact_id}")
async def update_contact(contact_id: str, contact: ContactCreate, current_user: dict = Depends(get_current_user)):
    query = owned(current_user, contact_id)
    await check_existing(query["user_id"], contact.phone, query["_id"])
    try:
        row = await db.db.contacts.find_one_and_update(query, {"$set": {**contact.model_dump(), "canonical_phone": contact.phone}}, return_document=ReturnDocument.AFTER)
    except DuplicateKeyError:
        raise HTTPException(409, "This phone number is already saved.") from None
    if not row:
        raise HTTPException(404, "Contact not found")
    return public_contact(row)


@router.delete("/{contact_id}")
async def delete_contact(contact_id: str, current_user: dict = Depends(get_current_user)):
    result = await db.db.contacts.delete_one(owned(current_user, contact_id))
    if not result.deleted_count:
        raise HTTPException(404, "Contact not found")
    return {"status": "deleted"}
