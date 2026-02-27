import numpy as np
from sentence_transformers import SentenceTransformer
from sklearn.metrics.pairwise import cosine_similarity
from backend_ai.data.question_categories import QUESTION_CATEGORIES
from typing import Dict, Tuple

class AutofillService:
    def __init__(self):
        # Using a lightweight model for speed
        self.model = SentenceTransformer('all-MiniLM-L6-v2')
        self.category_embeddings = self._precompute_embeddings()

    def _precompute_embeddings(self) -> Dict[str, np.ndarray]:
        """Precompute embeddings for all reference questions in each category."""
        embeddings = {}
        for category, questions in QUESTION_CATEGORIES.items():
            embeddings[category] = self.model.encode(questions)
        return embeddings

    def analyze_question(self, user_question: str, user_profile: dict) -> Tuple[str, float, str]:
        """
        Analyzes the question, finds the best matching category, 
        and returns the answer from the user profile.
        """
        question_embedding = self.model.encode([user_question])
        
        best_category = "unknown"
        max_similarity = 0.0

        for category, ref_embeddings in self.category_embeddings.items():
            # Calculate similarity of user question against all questions in this category
            similarities = cosine_similarity(question_embedding, ref_embeddings)[0]
            current_max = np.max(similarities)
            
            if current_max > max_similarity:
                max_similarity = current_max
                best_category = category

        # Confidence threshold
        if max_similarity < 0.6:
            return "Unable to determine answer with high confidence.", float(max_similarity), "unknown"

        # Map category to user profile data
        answer = self._get_answer_for_category(best_category, user_profile)
        
        return answer, float(max_similarity), best_category

    def _get_answer_for_category(self, category: str, profile: dict) -> str:
        """Helper to map a category to a specific field in the user profile."""
        mapping = {
            "work_authorization": profile.get("work_authorization", "Yes"),
            "visa_sponsorship": profile.get("require_sponsorship", "No"),
            "veteran_status": profile.get("veteran_status", "No"),
            "disability_status": profile.get("disability", "No"),
            "relocate": profile.get("willing_to_relocate", "Yes"),
            "criminal_history": profile.get("criminal_history", "No")
        }
        return mapping.get(category, "N/A")

# Singleton instance
autofill_service = AutofillService()
