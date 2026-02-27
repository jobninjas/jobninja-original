
import os
import asyncio
from motor.motor_asyncio import AsyncIOMotorClient
from dotenv import load_dotenv
from datetime import datetime, timezone

async def manual_save():
    load_dotenv()
    mongo_url = os.environ.get("MONGO_URL", "mongodb://localhost:27017/")
    db_name = os.environ.get("DB_NAME", "nova_squad")
    
    print(f"Connecting to {mongo_url}, DB: {db_name}")
    client = AsyncIOMotorClient(mongo_url)
    db = client[db_name]
    
    email = "harshith.kavivas@gmail.com"
    
    profile_data = {
        "email": email,
        "updated_at": datetime.now(timezone.utc).isoformat(),
        "person": {
            "firstName": "Harshith",
            "lastName": "Kavivas",
            "fullName": "Harshith Kavivas",
            "phone": "+1 (555) 123-4567",
            "email": email
        },
        "address": {
            "city": "Hyderabad",
            "country": "India"
        }
    }
    
    print(f"Attempting to upsert profile for {email}...")
    result = await db.profiles.update_one(
        {"email": email}, {"$set": profile_data}, upsert=True
    )
    
    print(f"Success! Modified: {result.modified_count}, Upserted: {result.upserted_id}")
    
    # Verify
    saved = await db.profiles.find_one({"email": email})
    if saved:
        print("Verified: Profile is in DB.")
    else:
        print("Error: Profile NOT found even after save!")

    client.close()

if __name__ == "__main__":
    asyncio.run(manual_save())
