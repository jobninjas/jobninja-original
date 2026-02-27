import os
from collections import Counter
from typing import Dict, List, Optional
from motor.motor_asyncio import AsyncIOMotorClient

class LearningService:
    def __init__(self):
        self.mongo_url = os.getenv("MONGO_URL", "mongodb://localhost:27017/")
        self.db_name = os.getenv("DB_NAME", "nova_squad")
        self.client = None
        self.db = None
        self.learned_patterns = {} # category -> {question_variation -> preferred_answer}
        self.CORRECTION_THRESHOLD = 5

    async def _connect(self):
        if not self.client:
            self.client = AsyncIOMotorClient(self.mongo_url)
            self.db = self.client[self.db_name]
            # Initialize patterns on startup
            await self._analyze_all_patterns()

    async def store_correction(self, data: dict):
        """Stores a new correction and checks if we've learned a new pattern."""
        await self._connect()
        try:
            await self.db.corrections.insert_one(data)
            # Re-analyze patterns for this specific category and question
            await self._analyze_patterns_for_question(data['question_text'], data['matched_category'])
        except Exception as e:
            print(f"[LearningService] Error storing correction: {e}")

    async def _analyze_all_patterns(self):
        """Initial scan of all corrections to build the learned_patterns cache."""
        try:
            # Aggregate corrections by question, category, and answer
            pipeline = [
                {"$group": {
                    "_id": {
                        "q": "$question_text",
                        "cat": "$matched_category",
                        "ans": "$corrected_answer"
                    },
                    "count": {"$sum": 1}
                }},
                {"$match": {"count": {"$gte": self.CORRECTION_THRESHOLD}}}
            ]
            
            async for doc in self.db.corrections.aggregate(pipeline):
                info = doc["_id"]
                cat = info["cat"]
                q = info["q"]
                ans = info["ans"]
                
                if cat not in self.learned_patterns:
                    self.learned_patterns[cat] = {}
                self.learned_patterns[cat][q] = ans
            
            print(f"[LearningService] Initialized {sum(len(v) for v in self.learned_patterns.values())} learned patterns.")
        except Exception as e:
            print(f"[LearningService] Error during initial analysis: {e}")

    async def _analyze_patterns_for_question(self, question: str, category: str):
        """Checks if a specific question has hit the threshold for a new pattern."""
        try:
            pipeline = [
                {"$match": {"question_text": question, "matched_category": category}},
                {"$group": {
                    "_id": "$corrected_answer",
                    "count": {"$sum": 1}
                }},
                {"$match": {"count": {"$gte": self.CORRECTION_THRESHOLD}}},
                {"$sort": {"count": -1}},
                {"$limit": 1}
            ]
            
            async for doc in self.db.corrections.aggregate(pipeline):
                ans = doc["_id"]
                if category not in self.learned_patterns:
                    self.learned_patterns[category] = {}
                
                if self.learned_patterns[category].get(question) != ans:
                    self.learned_patterns[category][question] = ans
                    print(f"[LearningService] LEARNED: {category} | '{question}' -> '{ans}'")
                    
        except Exception as e:
            print(f"[LearningService] Analysis error: {e}")

    def get_learned_answer(self, category: str, question_text: str) -> Optional[str]:
        """Returns a learned answer if it exists for this specific question/category."""
        if category in self.learned_patterns:
            return self.learned_patterns[category].get(question_text)
        return None

# Singleton
learning_service = LearningService()
