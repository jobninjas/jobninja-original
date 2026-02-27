
import os
import asyncio
from motor.motor_asyncio import AsyncIOMotorClient
from dotenv import load_dotenv

async def check_profiles():
    # Force UTF-8 encoding for stdout
    import sys
    import io
    if sys.stdout.encoding != 'utf-8':
        sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')

    load_dotenv()
    mongo_url = os.environ.get("MONGO_URL", "mongodb://localhost:27017/")
    db_name = os.environ.get("DB_NAME", "nova_squad")
    
    print(f"Connecting to {mongo_url}, DB: {db_name}")
    client = AsyncIOMotorClient(mongo_url)
    db = client[db_name]
    
    email = "harshith.kavivas@gmail.com"
    
    # Check users collection
    user_count = await db.users.count_documents({"email": email})
    print(f"User count for {email}: {user_count}")
    
    # Check profiles collection
    profile = await db.profiles.find_one({"email": email})
    if profile:
        print(f"Profile FOUND for {email}")
        print(f"Updated At: {profile.get('updated_at')}")
        print(f"Data keys: {list(profile.keys())}")
        if "person" in profile:
            person = profile["person"]
            print(f"Person Data: {person}")
            print(f"Phone Device Type: {person.get('phoneDeviceType')}")
            print(f"Country Phone Code: {person.get('countryPhoneCode')}")
    else:
        print(f"Profile NOT FOUND for {email}")
        
        # Check all profiles just in case
        all_profiles = await db.profiles.count_documents({})
        print(f"Total profiles in DB: {all_profiles}")
        if all_profiles > 0:
            print("Listing all profile emails:")
            async for p in db.profiles.find({}, {"email": 1}):
                print(f"- {p.get('email')}")

    client.close()

if __name__ == "__main__":
    asyncio.run(check_profiles())
