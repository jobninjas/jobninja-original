from fastapi import FastAPI
from backend_ai.api.routes import router as ai_router
import uvicorn

app = FastAPI(title="JobNinja AI Autofill Engine")

# Register routes
app.include_router(ai_router, prefix="/api")

@app.get("/")
async def health_check():
    return {"status": "online", "model": "all-MiniLM-L6-v2"}

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8001)
