# Learnova – AI-Powered Study Assistant

React + Tailwind frontend, FastAPI backend, Gemini AI, JWT + Google sign-in, SQL database.

## Features
Landing page, email + Google login, dashboard, notes summarizer (PDF/DOCX/TXT), quiz generator with AI grading, concept explainer,
study planner (multiple plans, manual tasks, reminders), streaming AI chat with maths and code rendering, library (search, subject,
tags, rename, export to Markdown/Word/PDF), analytics with monthly reports, profile and dark mode.

## Run locally
**Backend**
```bash
cd backend
python -m venv venv && venv\Scripts\activate        # Mac/Linux: source venv/bin/activate
pip install -r requirements.txt
copy .env.example .env                               # Mac/Linux: cp .env.example .env  -> fill JWT_SECRET and GEMINI_API_KEY
uvicorn main:app --reload                            # http://localhost:8000/docs
```
**Frontend**
```bash
cd frontend
npm install
copy .env.example .env                               # set VITE_API_URL=http://localhost:8000
npm run dev                                          # http://localhost:5173
```

## Tests
```bash
cd backend && pip install -r requirements-dev.txt && pytest
```

## Configuration (backend/.env)
JWT_SECRET, GEMINI_API_KEY, GEMINI_MODEL, DATABASE_URL (SQLite by default; PostgreSQL in production), GOOGLE_CLIENT_ID,
FRONTEND_ORIGIN, TOKEN_HOURS, and optional SMTP_* settings for password-reset emails (without them the link is printed in the server log).

## Deploy
See render.yaml (backend + PostgreSQL on Render) and frontend/vercel.json (frontend on Vercel). Set VITE_API_URL to the backend URL
before building the frontend, and FRONTEND_ORIGIN on the backend to the frontend URL.

## Notes
Rate limiting is in-memory per server. Use Redis if you run several backend instances. AI output can be wrong; the Terms page says so.
Replace the placeholder contact email in frontend/src/pages/Legal.jsx.