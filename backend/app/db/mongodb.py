import asyncio
import logging
import time
from urllib.parse import urlsplit

from pymongo import AsyncMongoClient
from pymongo.errors import PyMongoError

from app.core.config import settings


logger = logging.getLogger(__name__)
RETRY_AFTER_SECONDS = 30


class StorageUnavailable(Exception):
    """The persistent database is not reachable right now."""


def database_host(url):
    # Log the cluster host only. The connection string can carry a user name and password.
    try:
        return urlsplit(url).hostname or "unknown host"
    except ValueError:
        return "unknown host"


class Database:
    def __init__(self):
        self.client = None
        self._db = None
        self._lock = None
        self._last_attempt = None

    @property
    def db(self):
        if self._db is None:
            raise StorageUnavailable()
        return self._db

    @property
    def ready(self):
        return self._db is not None

    async def connect(self):
        client = None
        try:
            client = AsyncMongoClient(settings.MONGODB_URL, serverSelectionTimeoutMS=5000, tz_aware=True)
            database = client[settings.DB_NAME]
            await client.admin.command("ping")
            await database.users.create_index("email", unique=True)
            await database.profiles.create_index("user_id")
            await database.contacts.create_index("user_id")
            await database.contacts.create_index(
                [("user_id", 1), ("canonical_phone", 1)], unique=True,
                partialFilterExpression={"canonical_phone": {"$type": "string"}},
            )
            await database.incidents.create_index([("user_id", 1), ("timestamp", -1)])
            await database.users_otp.create_index([("email", 1), ("purpose", 1)], unique=True)
            await database.users_otp.create_index("expires_at", expireAfterSeconds=0)
        except Exception as exc:
            if client is not None:
                await client.close()
            logger.warning("Database unavailable at %s (%s)", database_host(settings.MONGODB_URL), type(exc).__name__)
            raise RuntimeError("Persistent database or required indexes unavailable") from None
        await self.disconnect()
        self.client, self._db = client, database
        logger.info("Database connected at %s", database_host(settings.MONGODB_URL))

    async def ensure(self):
        """Connect on first use, retrying at most every RETRY_AFTER_SECONDS while storage is down."""
        if self._db is not None:
            return True
        if self._lock is None:
            self._lock = asyncio.Lock()
        async with self._lock:
            if self._db is not None:
                return True
            now = time.monotonic()
            if self._last_attempt is not None and now - self._last_attempt < RETRY_AFTER_SECONDS:
                return False
            self._last_attempt = now
            try:
                await self.connect()
            except (RuntimeError, PyMongoError):
                return False
            return True

    async def disconnect(self):
        if self.client is not None:
            await self.client.close()
        self.client = None
        self._db = None


db = Database()
