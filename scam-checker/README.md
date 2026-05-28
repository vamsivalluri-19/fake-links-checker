# ScamChecker — AI-Powered Website Trust Checker

A full-stack scam detection web application powered by Claude AI.

## Project Structure

```
scam-checker/
├── frontend/          # React + Vite frontend
├── backend/           # Node.js + Express API
├── chrome-extension/  # Chrome browser extension
└── README.md
```

---

## Prerequisites

Make sure you have these installed:
- **Node.js** v18+ → https://nodejs.org
- **npm** v9+
- **VS Code** → https://code.visualstudio.com
- A free **Anthropic API key** → https://console.anthropic.com

---

## Step 1 — Open in VS Code

1. Unzip / clone the project folder
2. Open VS Code
3. Go to **File → Open Folder** → select `scam-checker/`
4. Open the integrated terminal: **Terminal → New Terminal** (or `Ctrl+` `)

---

## Step 2 — Setup Backend

```bash
cd backend
npm install
cp .env.example .env
```

Edit `.env` and add your **Anthropic API key**:
```
ANTHROPIC_API_KEY=sk-ant-api03-your-key-here
```

Start the backend:
```bash
npm run dev
```

Backend runs on → **http://localhost:5000**

---

## Step 3 — Setup Frontend

Open a **second terminal** in VS Code (click the `+` icon in the terminal panel):

```bash
cd frontend
npm install
cp .env.example .env
```

Start the frontend:
```bash
npm run dev
```

Frontend runs on → **http://localhost:5173**

---

## Step 4 — Open in Browser

Visit **http://localhost:5173** — the full app is running!

- Enter any URL like `amazon.com` or `free-gift-card.xyz`
- Click **Check URL** to get an AI-powered trust score
- View the Dashboard at `/dashboard`

---

## Chrome Extension (Optional)

1. Open Chrome → go to `chrome://extensions`
2. Enable **Developer mode** (top right toggle)
3. Click **Load unpacked** → select the `chrome-extension/` folder
4. The extension icon appears in your toolbar
5. Visit any website and click the icon to see its trust score

---

## Environment Variables

### Backend (`backend/.env`)
| Variable | Required | Description |
|---|---|---|
| `PORT` | No | Default: 5000 |
| `MONGODB_URI` | No | MongoDB connection (optional, uses in-memory cache without it) |
| `FRONTEND_URL` | No | Default: http://localhost:5173 |
| `PROFILE_SCRAPER_URL` | No | Python scraper base URL, default: http://localhost:8010 |
| `PROFILE_SCRAPER_TIMEOUT_MS` | No | Scraper request timeout in ms, default: 25000 |
| `PROFILE_AI_URL` | No | Optional profile scoring AI endpoint, default: http://localhost:8001/predict-profile |

### Frontend (`frontend/.env`)
| Variable | Required | Description |
|---|---|---|
| `VITE_API_URL` | No | Backend URL, default: http://localhost:5000 |

---

## Optional: Real Profile Scraper Service (Python)

Profile analysis in backend now supports fetching live profile signals from a Python service before using fallback simulated data.

### 1) Install and run scraper service

```bash
cd scraper-service
python -m venv .venv
# Windows PowerShell
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn main:app --reload --port 8010
```

Health check: `http://localhost:8010/health`

### 2) Configure backend (optional)

Set in `backend/.env`:

```env
PROFILE_SCRAPER_URL=http://localhost:8010
PROFILE_SCRAPER_TIMEOUT_MS=25000
PROFILE_AI_URL=http://localhost:8001/predict-profile
```

If scraper service is unavailable, backend automatically falls back to simulated profile data and rule-based analysis.

### Live vs fallback data

Profile responses include `profile_data_source`:

- `live-scraper`: Authenticated scraper path returned profile data.
- `public-fallback`: Public profile page fallback returned real followers/following/posts.
- `placeholder-fallback`: Could not obtain live/public profile metrics; placeholder values were used.

Account age notes:

- Instagram often does not expose exact account creation date.
- If age cannot be inferred safely, API returns `account_age_days: null` and `account_age_source: unavailable`.
- UI shows `N/A` for account age in that case.

### Troubleshooting live Instagram accuracy

Use backend diagnostics endpoint:

```bash
curl http://localhost:5000/api/profile/debug-scraper
```

Run the scraper auth checker directly:

```bash
cd scraper-service
python check_instagram_auth.py
```

Look for `login_status`:

- `session_loaded`, `logged_in_and_session_saved`, or `sessionid_login` means live auth is working.
- `login_failed` means Instagram rejected current auth.

If username/password login fails, you can provide an active Instagram cookie session:

```env
INSTAGRAM_SESSIONID=...
INSTAGRAM_CSRFTOKEN=...
```

Also set backend strict mode for live-only profile checks:

```env
PROFILE_STRICT_LIVE_MODE=true
PROFILE_ALLOW_DEMO_PROFILES=false
```

---

## Tech Stack

- **Frontend**: React 18, Vite, Tailwind CSS, Axios
- **Backend**: Node.js, Express, Anthropic SDK
- **Extension**: Vanilla JS, Chrome Manifest V3
- **AI**: Claude claude-sonnet-4-20250514 (claude-sonnet-4-20250514)
