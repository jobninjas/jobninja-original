from pydantic import BaseModel
from typing import Optional

class QuestionRequest(BaseModel):
    question: str
    field_type: str = "input"
    hostname: Optional[str] = None

class QuestionResponse(BaseModel):
    answer: str
    confidence: float
    matched_category: str

class CorrectionRequest(BaseModel):
    question_text: str
    predicted_answer: str
    corrected_answer: str
    matched_category: str
    similarity_score: float
    hostname: Optional[str] = None
