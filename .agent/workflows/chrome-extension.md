---
description: Chrome Extension Development Workflow
---

# Chrome Extension Development Workflow

This workflow is for strictly working on the JobNinja Chrome extension (`chrome-extension-v3`).

## 1. Setup & Environment
- **AI Backend**: Ensure the AI microservice in `backend_ai` is running.
  - Port: 8001
  - Command: `python -m backend_ai.main` (Run from project root)
- **Main Backend**: Ensure the core backend in `backend` is running for auth and profile data.
  - Port: 8000
  - Command: `python -m uvicorn server:app --port 8000`

## 2. Testing the Extension
- Open Chrome and navigate to `chrome://extensions`.
- Enable "Developer mode".
- Click "Load unpacked" and select the `chrome-extension-v3` folder.
- Test on different ATS sites (Workday, Greenhouse, Lever).

## 3. Modifying Logic
- **`content.js`**: Core DOM scanning and field detection.
- **`background.js`**: API communication and tokens.
- **`atsHandlers/`**: Platform-specific logic for Greenhouse, Workday, etc.
- **`dashboard-bridge.js`**: Synchronizes auth from the web dashboard.

## 4. AI Learning System
- When a user corrects an autofilled field, the extension sends a `STORE_CORRECTION` message.
- The `backend_ai` service stores these in `data/corrections.json`.
- Patterns are learned once a correction is repeated 5+ times.

## 5. Deployment
- Increment the version in `manifest.json`.
- Zip the `chrome-extension-v3` folder (excluding node_modules if any).
