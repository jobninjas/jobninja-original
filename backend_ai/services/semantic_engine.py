import numpy as np
from sentence_transformers import SentenceTransformer
from sklearn.metrics.pairwise import cosine_similarity
from backend_ai.data.question_categories import QUESTION_CATEGORIES
from backend_ai.services.learning_service import learning_service
from typing import Dict, Tuple, List, Optional
import functools

class SemanticMatchingEngine:
    def __init__(self):
        """
        Highly optimized semantic matching engine.
        Precomputes all reference embeddings into a single matrix for high-speed indexing.
        """
        try:
            print("[JobNinja AI] Loading Sentence Transformer Model...")
            # 'all-MiniLM-L6-v2' is the gold standard for speed/performance trade-off
            self.model = SentenceTransformer('all-MiniLM-L6-v2')
            
            print("[JobNinja AI] Building High-Speed Reference Matrix...")
            self.flat_questions = []
            self.flat_categories = []
            
            for category, questions in QUESTION_CATEGORIES.items():
                for q in questions:
                    self.flat_questions.append(q)
                    self.flat_categories.append(category)
            
            # Precompute all embeddings into one large matrix [N, 384]
            self.reference_matrix = self.model.encode(self.flat_questions, convert_to_tensor=False)
            print(f"[JobNinja AI] Indexed {len(self.flat_questions)} question variations.")
        except Exception as e:
            print(f"[JobNinja AI] FATAL: Engine initialization failed: {e}")
            self.model = None

    @functools.lru_cache(maxsize=2000)
    def _get_embedding(self, text: str) -> np.ndarray:
        """Cached embedding generation for maximum throughput."""
        if self.model is None: return np.zeros((384,))
        return self.model.encode([text])[0]

    def find_best_match(self, user_question: str) -> Tuple[str, float]:
        """
        Matrix-multiplication similarity search. 
        Extremely fast (sub-millisecond) even with thousands of categories.
        """
        if self.model is None: return "unknown", 0.0

        query_vec = self._get_embedding(user_question).reshape(1, -1)
        
        # Parallel cosine similarity across the entire index
        similarities = cosine_similarity(query_vec, self.reference_matrix)[0]
        
        # Find the single best matching question
        best_idx = np.argmax(similarities)
        best_score = float(similarities[best_idx])
        best_category = self.flat_categories[best_idx]

        return best_category, best_score

    async def get_autofill_result(self, question: str, field_type: str, profile: Optional[dict]) -> dict:
        """
        Structured result for Chrome Extension logic.
        """
        # 1. AI Analysis
        category, confidence = self.find_best_match(question)
        
        # 2. Priority 0: Check for LEARNED pattern
        learned_answer = learning_service.get_learned_answer(category, question)
        if learned_answer:
            return {
                "answer": learned_answer,
                "confidence": 1.0, # Learned answers are guaranteed matches
                "matched_category": category
            }

        # 3. Strict Thresholding
        if confidence < 0.60:
            return {
                "answer": "",
                "confidence": confidence,
                "matched_category": "unknown"
            }

        # 4. Dynamic Profile Extraction
        if not profile: profile = {}
        answer = self._map_category_to_answer(category, profile)

        return {
            "answer": answer,
            "confidence": confidence,
            "matched_category": category
        }

    def _map_category_to_answer(self, category: str, profile: dict) -> str:
        """Maps matched category to user profile fields."""
        mapping = {
            "work_authorization": profile.get("work_authorization", "Yes"),
            "visa_sponsorship": profile.get("visa_sponsorship_required", "No"),
            "veteran_status": profile.get("veteran_status", "No"),
            "disability_status": profile.get("disability_status", "No"),
            "relocate": profile.get("willing_to_relocate", "Yes"),
            "criminal_history": profile.get("criminal_history", "No"),
            "gender": profile.get("gender_identity") or profile.get("gender", "Identify as Male"),
            "race": profile.get("ethnicity") or profile.get("race", "Asian")
        }
        return mapping.get(category, "N/A")

# Singleton Engine
engine = SemanticMatchingEngine()
