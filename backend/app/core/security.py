import base64
import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone

import bcrypt
import jwt
from bson import ObjectId

from app.core.config import settings


def _password_digest(password: str) -> bytes:
    return base64.b64encode(hashlib.sha256(password.encode("utf-8")).digest())


# Cost 10 (1,024 rounds) is the commonly recommended minimum and takes a fraction of a second
# on Render's free server, where the library default of 12 took about two seconds per sign-in.
BCRYPT_ROUNDS = 10


def get_password_hash(password: str) -> str:
    # Prefix the scheme so accounts with the earlier passlib bcrypt format still work.
    return "bcrypt-sha256:" + bcrypt.hashpw(_password_digest(password), bcrypt.gensalt(BCRYPT_ROUNDS)).decode("ascii")


def needs_rehash(stored: str) -> bool:
    """True for hashes made with the older format or a different cost."""
    if not isinstance(stored, str) or not stored.startswith("bcrypt-sha256:"):
        return True
    parts = stored.split(":", 1)[1].split("$")
    return len(parts) < 3 or parts[2] != f"{BCRYPT_ROUNDS:02d}"


def verify_password(password: str, stored: str) -> bool:
    if not isinstance(stored, str):
        return False
    try:
        if stored.startswith("bcrypt-sha256:"):
            return bcrypt.checkpw(_password_digest(password), stored.split(":", 1)[1].encode("ascii"))
        # Earlier releases used ordinary bcrypt with its 72-byte input limit.
        return bcrypt.checkpw(password.encode("utf-8")[:72], stored.encode("ascii"))
    except (ValueError, UnicodeError):
        return False


def otp_digest(email: str, purpose: str, code: str) -> str:
    body = f"otp\0{purpose}\0{email}\0{code}".encode("utf-8")
    return hmac.new(settings.SECRET_KEY.encode("utf-8"), body, hashlib.sha256).hexdigest()


def _token(data: dict, token_type: str, lifetime: timedelta) -> str:
    now = datetime.now(timezone.utc)
    return jwt.encode({**data, "iat": now, "exp": now + lifetime, "type": token_type,
                       "jti": secrets.token_hex(16)}, settings.SECRET_KEY, algorithm="HS256")


def create_access_token(data: dict) -> str:
    return _token(data, "access", timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES))


def create_refresh_token(data: dict) -> str:
    return _token(data, "refresh", timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS))


def verify_token(token: str, expected_type: str = "access"):
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=["HS256"],
                             options={"require": ["exp", "sub", "user_id", "type"]})
        if (payload["type"] != expected_type or not isinstance(payload["sub"], str)
                or not isinstance(payload["user_id"], str) or not ObjectId.is_valid(payload["user_id"])):
            return None
        return {"email": payload["sub"], "user_id": payload["user_id"], "sv": payload.get("sv", 0)}
    except jwt.InvalidTokenError:
        return None
