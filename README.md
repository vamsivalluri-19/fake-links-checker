# Fake Links Checker

AI-powered scam detection platform for suspicious links and social profiles.

This repository contains a full-stack project with:

- React frontend dashboard
- Node.js/Express backend API
- Python FastAPI scraper service for live profile signals
- Chrome extension for quick on-page checks

## Repository Layout

```text
.
├── run-live-project.ps1           # Root launcher (delegates to nested script)
└── scam-checker/
	├── backend/                   # Express API
	├── frontend/                  # React + Vite app
	├── chrome-extension/          # Browser extension (Manifest V3)
	├── scraper-service/           # FastAPI profile scraper
	└── run-live-project.ps1       # Main multi-service launcher
```

## Features

- URL trust/scam analysis workflow
- Dashboard with history and report views
- Profile analysis pipeline with live scraper fallback behavior
- Browser extension integration for quick checks

## Prerequisites

- Node.js 18+
- npm 9+
- Python 3.10+
- PowerShell (Windows)

## Quick Start (Windows, One Command)

From the repository root:

```powershell
./run-live-project.ps1
```

This launches:

- Backend: http://localhost:5000
- Frontend: http://localhost:5173
- Scraper service: http://localhost:8010

The script auto-installs missing dependencies for backend/frontend and creates a Python virtual environment for the scraper service when needed.

## Manual Setup

### 1. Backend

```powershell
cd scam-checker/backend
npm install
Copy-Item .env.example .env
npm run dev
```

### 2. Frontend

Open a second terminal:

```powershell
cd scam-checker/frontend
npm install
npm run dev
```

### 3. Scraper Service

Open a third terminal:

```powershell
cd scam-checker/scraper-service
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn main:app --reload --port 8010
```

## Environment Variables

### Backend (scam-checker/backend/.env)

| Variable | Required | Description |
|---|---|---|
| PORT | No | API port (default: 5000) |
| FRONTEND_URL | No | Frontend URL (default: http://localhost:5173) |
| MONGODB_URI | No | MongoDB connection string |
| PROFILE_SCRAPER_URL | No | Scraper base URL (default: http://localhost:8010) |
| PROFILE_SCRAPER_TIMEOUT_MS | No | Scraper timeout in ms (default: 25000) |
| PROFILE_AI_URL | No | Optional profile AI endpoint |
| PROFILE_STRICT_LIVE_MODE | No | Enforce live scraper-only profile mode |
| PROFILE_ALLOW_DEMO_PROFILES | No | Allow or deny demo profiles fallback |

### Frontend (scam-checker/frontend/.env)

| Variable | Required | Description |
|---|---|---|
| VITE_API_URL | No | Backend URL (default: http://localhost:5000) |

## Chrome Extension (Optional)

1. Open Chrome and go to chrome://extensions
2. Enable Developer mode
3. Click Load unpacked
4. Select the folder scam-checker/chrome-extension

## API + Service Health Checks

- Backend root: http://localhost:5000
- Scraper health: http://localhost:8010/health
- Scraper debug endpoint (via backend): http://localhost:5000/api/profile/debug-scraper

## Tech Stack

- Frontend: React, Vite, Tailwind CSS
- Backend: Node.js, Express, Mongoose, Axios
- Scraper: FastAPI, Uvicorn, Instaloader, snscrape
- Extension: Chrome Manifest V3 (Vanilla JS)