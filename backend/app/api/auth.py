import secrets
import time
from datetime import datetime, timedelta, timezone

from bson import ObjectId
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError
from starlette.concurrency import run_in_threadpool

from app.core.limiter import limited
from app.core.security import (create_access_token, create_refresh_token, get_password_hash, needs_rehash,
                               otp_digest, verify_password, verify_token)
from app.db.mongodb import db
from app.models.models import ForgotPasswordRequest, ResetPasswordRequest, Token, UserCreate, VerifySignupRequest
from app.services.email_service import send_otp_email

router = APIRouter()
MAX_FAILED_LOGINS = 8
LOCKOUT = timedelta(minutes=15)
# Spend the same bcrypt work for an unknown address as for a wrong password.
_UNKNOWN_USER_HASH = get_password_hash(secrets.token_urlsafe(16))
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/login")


def session_tokens(user):
    data = {"sub": user["email"], "user_id": str(user["_id"]), "sv": user.get("session_version", 0)}
    return {"access_token": create_access_token(data), "refresh_token": create_refresh_token(data),
            "token_type": "bearer"}


# The database is a long way from the server, so each lookup costs a few hundred milliseconds.
# Remember an account's session state briefly. Password resets and deletions on this server
# clear the entry at once; elsewhere the entry expires within OWNER_TTL seconds.
OWNER_TTL = 30
_owners = {}


def forget_owner(user_id):
    _owners.pop(str(user_id), None)


async def load_owner(user_id):
    cached = _owners.get(user_id)
    if cached and cached[0] > time.monotonic():
        return cached[1]
    user = await db.db.users.find_one({"_id": ObjectId(user_id)}, {"email": 1, "session_version": 1, "deleting": 1})
    if user:
        if len(_owners) > 5000:
            _owners.clear()
        _owners[user_id] = (time.monotonic() + OWNER_TTL, user)
    return user


async def token_owner(token, token_type="access", allow_deletion=False):
    claims = verify_token(token, token_type)
    user = None
    if claims is not None:
        user = await (db.db.users.find_one({"_id": ObjectId(claims["user_id"])},
                                           {"email": 1, "session_version": 1, "deleting": 1})
                      if allow_deletion or token_type != "access" else load_owner(claims["user_id"]))
    if (not user or claims["sv"] != user.get("session_version", 0) or claims["email"] != user["email"]
            or (user.get("deleting") and not allow_deletion)):
        raise HTTPException(401, "Invalid or expired credentials", headers={"WWW-Authenticate": "Bearer"})
    return user


async def get_current_user(token: str = Depends(oauth2_scheme)):
    user = await token_owner(token)
    return {"user_id": str(user["_id"]), "email": user["email"]}


async def issue_code(email, purpose):
    now = datetime.now(timezone.utc)
    code = f"{secrets.randbelow(1_000_000):06d}"
    digest = otp_digest(email, purpose, code)
    # Unique (email, purpose) prevents concurrent sends from resetting the cooldown.
    try:
        await db.db.users_otp.update_one(
            {"email": email, "purpose": purpose, "$or": [
                {"last_sent": {"$lte": now - timedelta(seconds=60)}}, {"last_sent": {"$exists": False}}]},
            {"$set": {"otp_hash": digest, "expires_at": now + timedelta(minutes=10),
                      "last_sent": now, "attempts": 0}}, upsert=True)
    except DuplicateKeyError:
        raise HTTPException(429, "A code was requested recently. Please wait one minute.") from None
    if not await send_otp_email(email, code, purpose):
        await db.db.users_otp.delete_one({"email": email, "purpose": purpose, "otp_hash": digest})
        raise HTTPException(503, "Verification email is temporarily unavailable.")


async def consume_code(email, purpose, code):
    digest = otp_digest(email, purpose, code)
    now = datetime.now(timezone.utc)
    eligible = {"email": email, "purpose": purpose, "expires_at": {"$gt": now}, "attempts": {"$lt": 3}}
    # One-time consume is atomic, including under simultaneous successful submissions.
    record = await db.db.users_otp.find_one_and_delete({**eligible, "otp_hash": digest})
    if record is None:
        await db.db.users_otp.update_one({**eligible, "otp_hash": {"$ne": digest}}, {"$inc": {"attempts": 1}})
        raise HTTPException(400, "Invalid or expired verification code")


@router.post("/signup")
@limited(10)
async def signup(request: Request, user: UserCreate):
    if await db.db.users.find_one({"email": user.email}, {"_id": 1}):
        raise HTTPException(400, "Email already registered")
    await issue_code(user.email, "signup")
    return {"message": "Verification code requested. Check your email."}


@router.post("/verify-signup", response_model=Token, status_code=status.HTTP_201_CREATED)
@limited(20)
async def verify_signup(request: Request, data: VerifySignupRequest):
    await consume_code(data.email, "signup", data.otp)
    user = {"email": data.email, "hashed_password": await run_in_threadpool(get_password_hash, data.password)}
    try:
        await db.db.users.insert_one(user)
    except DuplicateKeyError:
        raise HTTPException(400, "Email already registered") from None
    return session_tokens(user)


@router.post("/forgot-password")
@limited(10)
async def forgot_password(request: Request, data: ForgotPasswordRequest):
    if await db.db.users.find_one({"email": data.email, "deleting": {"$ne": True}}, {"_id": 1}):
        await issue_code(data.email, "reset_password")
    return {"message": "If the account exists, check your email for a password reset code."}


@router.post("/reset-password")
@limited(20)
async def reset_password(request: Request, data: ResetPasswordRequest):
    await consume_code(data.email, "reset_password", data.otp)
    hashed = await run_in_threadpool(get_password_hash, data.new_password)
    result = await db.db.users.update_one({"email": data.email, "deleting": {"$ne": True}},
                                          {"$set": {"hashed_password": hashed}, "$inc": {"session_version": 1},
                                           "$unset": {"failed_logins": "", "locked_until": ""}})
    if not result.matched_count:
        raise HTTPException(400, "Invalid password reset request")
    user = await db.db.users.find_one({"email": data.email}, {"_id": 1})
    if user:
        forget_owner(user["_id"])
    return {"message": "Password updated. Sign in with your new password."}


@router.post("/login", response_model=Token)
@limited(20)
async def login(request: Request, background: BackgroundTasks, form_data: OAuth2PasswordRequestForm = Depends()):
    email = form_data.username.strip().lower()
    password = form_data.password
    user = await db.db.users.find_one({"email": email}) if 0 < len(email) <= 320 else None
    now = datetime.now(timezone.utc)
    if user and user.get("locked_until") and user["locked_until"] > now:
        raise HTTPException(429, "Too many sign-in attempts. Try again in 15 minutes or reset your password.",
                            headers={"Retry-After": str(int(LOCKOUT.total_seconds()))})
    stored = user["hashed_password"] if user else _UNKNOWN_USER_HASH
    valid = len(password) <= 4096 and await run_in_threadpool(verify_password, password, stored)
    if not user or not valid:
        if user:
            # Count failures per account, so guessing is limited even across many addresses.
            updated = await db.db.users.find_one_and_update(
                {"_id": user["_id"]}, {"$inc": {"failed_logins": 1}}, {"failed_logins": 1},
                return_document=ReturnDocument.AFTER)
            if updated and updated.get("failed_logins", 0) >= MAX_FAILED_LOGINS:
                await db.db.users.update_one({"_id": user["_id"]},
                                             {"$set": {"locked_until": now + LOCKOUT, "failed_logins": 0}})
        raise HTTPException(401, "Incorrect email or password")
    if user.get("deleting"):
        await erase_account(user)
        raise HTTPException(401, "Account was deleted")
    if user.get("failed_logins") or user.get("locked_until"):
        await db.db.users.update_one({"_id": user["_id"]}, {"$unset": {"failed_logins": "", "locked_until": ""}})
    if needs_rehash(stored):
        # Move older, slower hashes to the current cost after the response has gone out.
        background.add_task(upgrade_hash, user["_id"], stored, password)
    return session_tokens(user)


async def upgrade_hash(user_id, old_hash, password):
    hashed = await run_in_threadpool(get_password_hash, password)
    # Only replace the hash that was checked, so a password changed meanwhile is never undone.
    await db.db.users.update_one({"_id": user_id, "hashed_password": old_hash}, {"$set": {"hashed_password": hashed}})


@router.post("/refresh", response_model=Token)
@limited(60)
async def refresh_token(request: Request, token: str = Depends(oauth2_scheme)):
    return session_tokens(await token_owner(token, "refresh"))


@router.get("/me")
async def get_me(current_user: dict = Depends(get_current_user)):
    return current_user


async def erase_account(user):
    scope = {"user_id": str(user["_id"])}
    for name in ("profiles", "contacts", "incidents"):
        await db.db[name].delete_many(scope)
    await db.db.users_otp.delete_many({"email": user["email"]})
    await db.db.users.delete_one({"_id": user["_id"], "deleting": True})


@router.delete("/account")
async def delete_account(token: str = Depends(oauth2_scheme)):
    user = await token_owner(token, allow_deletion=True)
    await db.db.users.update_one({"_id": user["_id"]}, {"$set": {"deleting": True}})
    forget_owner(user["_id"])
    await erase_account(user)
    return {"message": "Account and associated records deleted."}
