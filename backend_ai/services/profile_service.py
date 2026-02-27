import os
from motor.motor_asyncio import AsyncIOMotorClient
from typing import Optional, Dict

class ProfileService:
    def __init__(self):
        self.mongo_url = os.getenv("MONGO_URL", "mongodb://localhost:27017/")
        self.db_name = os.getenv("DB_NAME", "nova_squad")
        self.client = None
        self.db = None

    async def _connect(self):
        if not self.client:
            self.client = AsyncIOMotorClient(self.mongo_url)
            self.db = self.client[self.db_name]

    async def get_user_profile(self, email: str) -> Optional[Dict]:
        """Loads structured user profile from MongoDB."""
        await self._connect()
        try:
            # Check profiles collection first (richer data)
            profile = await self.db.profiles.find_one({"email": email})
            if profile:
                # Flat map some common fields for the engine
                # Use preferences if available
                prefs = profile.get("preferences", {})
                return {
                    "work_authorization": prefs.get("work_authorization") or profile.get("work_authorization", "Yes"),
                    "require_sponsorship": prefs.get("require_sponsorship") or profile.get("require_sponsorship", "No"),
                    "veteran_status": profile.get("veteran_status", "No"),
                    "disability": profile.get("disability", "No"),
                    "willing_to_relocate": prefs.get("willing_to_relocate") or profile.get("willing_to_relocate", "Yes"),
                    "criminal_history": profile.get("criminal_history", "No"),
                    "gender": profile.get("gender", "Identify as Male"),
                    "race": profile.get("race", "Asian")
                }
            
            # Fallback to users collection
            user = await self.db.users.find_one({"email": email})
            return user
        except Exception as e:
            print(f"[ProfileService] Error loading profile: {e}")
            return None

profile_service = ProfileService()
