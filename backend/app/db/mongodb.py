from pymongo import AsyncMongoClient
from app.core.config import settings


class Database:
    def __init__(self):
        self.client = None
        self.db = None

    async def connect(self):
        self.client = AsyncMongoClient(settings.MONGODB_URL, serverSelectionTimeoutMS=5000, tz_aware=True)
        try:
            self.db = self.client[settings.DB_NAME]
            await self.client.admin.command("ping")
            await self.db.users.create_index("email", unique=True)
            await self.db.profiles.create_index("user_id")
            await self.db.contacts.create_index("user_id")
            await self.db.contacts.create_index(
                [("user_id", 1), ("canonical_phone", 1)], unique=True,
                partialFilterExpression={"canonical_phone": {"$type": "string"}},
            )
            await self.db.incidents.create_index([("user_id", 1), ("timestamp", -1)])
            await self.db.users_otp.create_index([("email", 1), ("purpose", 1)], unique=True)
            await self.db.users_otp.create_index("expires_at", expireAfterSeconds=0)
        except Exception:
            await self.disconnect()
            raise RuntimeError("Persistent database or required indexes unavailable") from None

    async def disconnect(self):
        if self.client is not None:
            await self.client.close()
        self.client = None
        self.db = None


db = Database()
