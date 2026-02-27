from fastapi import APIRouter, HTTPException, Header
from backend_ai.api.models import QuestionRequest, QuestionResponse, CorrectionRequest
from backend_ai.services.semantic_engine import engine
from backend_ai.services.profile_service import profile_service
from backend_ai.services.learning_service import learning_service
import jwt
import os
from typing import Optional

router = APIRouter()

# Authentication configuration (should match main backend)
JWT_SECRET = os.getenv("JWT_SECRET", "super-secret-key-123")
JWT_ALGORITHM = "HS256"

@router.post("/analyze-question", response_model=QuestionResponse)
async def analyze_question(
    request: QuestionRequest, 
    token: Optional[str] = Header(None)
):
    """
    Intelligent autofill endpoint.
    Loads user profile from database and performs semantic matching.
    """
    try:
        user_profile = {}
        
        # 1. AUTHENTICATION / PROFILE LOADING
        if token:
            try:
                # Basic JWT decode to get email
                payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
                email = payload.get("sub")
                if email:
                    user_profile = await profile_service.get_user_profile(email)
            except Exception as auth_err:
                print(f"[AI Routes] Auth Warning: {auth_err}")

        # 2. SEMANTIC ANALYSIS
        # Uses sentence-transformers and cosine similarity inside the engine
        result = await engine.get_autofill_result(
            request.question, 
            request.field_type, 
            user_profile
        )
        
        return QuestionResponse(**result)

    except Exception as e:
        print(f"[AI Routes] Trace: {str(e)}")
        raise HTTPException(status_code=500, detail=f"AI Engine Error: {str(e)}")

@router.post("/store-correction")
async def store_correction(request: CorrectionRequest):
    """Stores user correction for future learning."""
    try:
        await learning_service.store_correction(request.dict())
        return {"status": "success", "message": "Correction recorded"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/health")
async def health():
    return {"status": "ok", "engine": "semantic-v2"}
