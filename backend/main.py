from dotenv import load_dotenv
load_dotenv()
"""Learnova backend: FastAPI + SQLAlchemy + JWT + Google OAuth + Gemini.
Run: uvicorn main:app --reload
"""
import os, json, datetime as dt
from typing import Optional, List
import httpx
from fastapi import FastAPI, Depends, HTTPException, Request
from fastapi.responses import StreamingResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import (create_engine, Column, Integer, String, Text, DateTime,
                        ForeignKey, JSON, Boolean, func)
from sqlalchemy.orm import declarative_base, sessionmaker, Session
from passlib.context import CryptContext
from jose import jwt, JWTError
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

# ---------- config (all secrets from environment) ----------
DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./learnova.db")  # postgresql+psycopg2://... or mysql+pymysql://...
if DATABASE_URL.startswith("postgres://"): DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql+psycopg2://", 1)
elif DATABASE_URL.startswith("postgresql://"): DATABASE_URL = DATABASE_URL.replace("postgresql://", "postgresql+psycopg2://", 1)
JWT_SECRET = os.environ["JWT_SECRET"]
GEMINI_API_KEY = os.environ["GEMINI_API_KEY"]
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-2.0-flash")
GOOGLE_CLIENT_ID = os.getenv("GOOGLE_CLIENT_ID", "")
FRONTEND_ORIGIN = os.getenv("FRONTEND_ORIGIN", "http://localhost:5173")
TOKEN_HOURS = int(os.getenv("TOKEN_HOURS", "24"))
if os.getenv("SENTRY_DSN"):  # optional error tracking
    import sentry_sdk
    sentry_sdk.init(dsn=os.getenv("SENTRY_DSN"), traces_sample_rate=0.0, send_default_pii=False)

engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {})
SessionLocal = sessionmaker(bind=engine, autoflush=False)
Base = declarative_base()
pwd = CryptContext(schemes=["bcrypt"], deprecated="auto")
bearer = HTTPBearer()

# ---------- models ----------
class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True)
    name = Column(String(100), nullable=False)
    email = Column(String(255), unique=True, index=True, nullable=False)
    password_hash = Column(String(255))  # null for Google-only users
    education_level = Column(String(60), default="")
    preferred_subjects = Column(JSON, default=list)
    avatar_url = Column(String(500), default="")
    settings = Column(JSON, default=dict)  # theme, notifications
    email_verified = Column(Boolean, default=False)
    created_at = Column(DateTime, default=dt.datetime.utcnow)

class Item(Base):  # summaries, quizzes, quiz results, explanations, study plans
    __tablename__ = "items"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), index=True, nullable=False)
    kind = Column(String(20), index=True)  # summary|quiz|result|concept|plan
    title = Column(String(200))
    subject = Column(String(100), default="")
    content = Column(JSON)
    created_at = Column(DateTime, default=dt.datetime.utcnow)

class Conversation(Base):
    __tablename__ = "conversations"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), index=True, nullable=False)
    title = Column(String(200), default="New chat")
    created_at = Column(DateTime, default=dt.datetime.utcnow)

class Message(Base):
    __tablename__ = "messages"
    id = Column(Integer, primary_key=True)
    conversation_id = Column(Integer, ForeignKey("conversations.id"), index=True)
    role = Column(String(10))  # user|model
    text = Column(Text)
    created_at = Column(DateTime, default=dt.datetime.utcnow)

class Activity(Base):
    __tablename__ = "activities"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), index=True, nullable=False)
    type = Column(String(30), index=True)  # login|logout|summary|quiz|concept|plan|chat|study_time
    module = Column(String(30), default="")
    minutes = Column(Integer, default=0)
    meta = Column(JSON, default=dict)
    created_at = Column(DateTime, default=dt.datetime.utcnow, index=True)

class Feedback(Base):
    __tablename__ = "feedback"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, index=True)
    email = Column(String(255))
    page = Column(String(200), default="")
    message = Column(Text)
    created_at = Column(DateTime, default=dt.datetime.utcnow)

Base.metadata.create_all(engine)

def migrate():
    """Adds new columns to an existing database (create_all only creates missing tables)."""
    from sqlalchemy import inspect, text
    if "email_verified" not in [c["name"] for c in inspect(engine).get_columns("users")]:
        with engine.begin() as conn:  # people who registered before verification existed count as verified
            conn.execute(text("ALTER TABLE users ADD COLUMN email_verified BOOLEAN DEFAULT TRUE"))
migrate()

TUTOR_SYSTEM = ("You are Learnova, a friendly academic tutor. Give accurate, step-by-step, student-friendly answers in Markdown. "
                "Write maths in LaTeX ($...$ inline, $$...$$ for blocks) and put code in fenced blocks with the language name.")

# ---------- simple in-memory rate limiter (per IP; use Redis if you run several servers) ----------
import time, collections
_hits = collections.defaultdict(list)
def rate_limit(name, limit, window):
    def dep(request: Request):
        ip = request.client.host if request.client else "unknown"
        key, now = (name, ip), time.time()
        _hits[key] = [t for t in _hits[key] if now - t < window]
        if len(_hits[key]) >= limit:
            raise HTTPException(429, "Too many requests. Please wait a moment and try again.")
        _hits[key].append(now)
    return dep
RL_AUTH = rate_limit("auth", 10, 60)
RL_AI = rate_limit("ai", 30, 60)

def send_email(to, subject, body):
    key = os.getenv("BREVO_API_KEY")          # preferred: Brevo HTTPS API (works on free hosts)
    if key:
        r = httpx.post("https://api.brevo.com/v3/smtp/email", timeout=20,
                       headers={"api-key": key, "accept": "application/json"},
                       json={"sender": {"email": os.getenv("EMAIL_FROM", ""), "name": "Learnova"},
                             "to": [{"email": to}], "subject": subject, "textContent": body})
        if r.status_code >= 300: raise RuntimeError(f"Brevo error {r.status_code}: {r.text[:200]}")
        return
    host = os.getenv("SMTP_HOST")
    if not host:
        print(f"[DEV email to {to}] {subject}\n{body}"); return
    import smtplib
    from email.message import EmailMessage
    m = EmailMessage(); m["From"] = os.getenv("SMTP_FROM", os.getenv("SMTP_USER", "")); m["To"] = to; m["Subject"] = subject; m.set_content(body)
    with smtplib.SMTP(host, int(os.getenv("SMTP_PORT", "587"))) as srv:
        srv.starttls(); srv.login(os.getenv("SMTP_USER", ""), os.getenv("SMTP_PASS", "")); srv.send_message(m)

def verification_required():
    v = os.getenv("REQUIRE_EMAIL_VERIFICATION", "auto").lower()
    return v == "true" or (v == "auto" and bool(os.getenv("BREVO_API_KEY") or os.getenv("SMTP_HOST")))

def send_verification(u):
    exp = dt.datetime.utcnow() + dt.timedelta(hours=48)
    token = jwt.encode({"sub": str(u.id), "purpose": "verify", "exp": exp}, JWT_SECRET, algorithm="HS256")
    send_email(u.email, "Verify your Learnova email", f"Welcome to Learnova! Confirm your email by opening this link (valid for 48 hours):\n{FRONTEND_ORIGIN}/verify?token={token}\n\nIf you didn't sign up, ignore this email.")

# ---------- helpers ----------
def get_db():
    db = SessionLocal()
    try: yield db
    finally: db.close()

def make_token(uid: int) -> str:
    exp = dt.datetime.utcnow() + dt.timedelta(hours=TOKEN_HOURS)
    return jwt.encode({"sub": str(uid), "exp": exp}, JWT_SECRET, algorithm="HS256")

def current_user(cred: HTTPAuthorizationCredentials = Depends(bearer), db: Session = Depends(get_db)) -> User:
    try:
        uid = int(jwt.decode(cred.credentials, JWT_SECRET, algorithms=["HS256"])["sub"])
    except (JWTError, ValueError, KeyError):
        raise HTTPException(401, "Invalid or expired session")
    user = db.get(User, uid)
    if not user: raise HTTPException(401, "User not found")
    return user

def log(db, uid, type_, module="", minutes=0, **meta):
    db.add(Activity(user_id=uid, type=type_, module=module, minutes=minutes, meta=meta)); db.commit()

GEMINI_MODELS = list(dict.fromkeys([GEMINI_MODEL, "gemini-2.5-flash", "gemini-flash-latest", "gemini-2.0-flash"]))
RETRY_CODES = (404, 429, 500, 503)

AI_DAILY_LIMIT = int(os.getenv("AI_DAILY_LIMIT", "100"))
AI_TYPES = ("summary", "quiz_generated", "concept", "plan", "chat")

def ai_used_today(db, uid):
    start = dt.datetime.utcnow().replace(hour=0, minute=0, second=0, microsecond=0)
    return db.query(func.count(Activity.id)).filter(Activity.user_id == uid, Activity.type.in_(AI_TYPES), Activity.created_at >= start).scalar() or 0

def check_quota(db, u):
    if verification_required() and not u.email_verified:
        raise HTTPException(403, "Please verify your email first. Check your inbox for the verification link.")
    if ai_used_today(db, u.id) >= AI_DAILY_LIMIT:
        raise HTTPException(429, f"You've reached today's limit of {AI_DAILY_LIMIT} AI requests. It resets at midnight UTC.")

_model_cache = {"t": 0.0, "models": []}

async def candidate_models():
    """Ask Google which Flash models this key can use (cached 1h), newest first, so retired model names never break the app."""
    import re
    if _model_cache["models"] and time.time() - _model_cache["t"] < 3600:
        return _model_cache["models"]
    found = []
    try:
        async with httpx.AsyncClient(timeout=8) as c:
            r = await c.get("https://generativelanguage.googleapis.com/v1beta/models", params={"key": GEMINI_API_KEY, "pageSize": 200})
        if r.status_code == 200:
            for m in r.json().get("models", []):
                n = m["name"].split("/")[-1]
                if "generateContent" in m.get("supportedGenerationMethods", []) and "flash" in n \
                        and not any(x in n for x in ("image", "tts", "live", "audio", "embedding", "robotics", "computer", "exp")):
                    found.append(n)
    except httpx.HTTPError:
        pass
    ver = lambda n: float((re.search(r"(\d+(?:\.\d+)?)", n) or [0, 0])[1])
    found.sort(key=lambda n: (-ver(n), "lite" in n, "preview" in n, n))
    models = list(dict.fromkeys([GEMINI_MODEL] + found[:8] + ["gemini-flash-latest"] + GEMINI_MODELS))
    # remember the answer for an hour (or 5 minutes if discovery failed) so we never block requests on it again
    _model_cache.update(t=time.time() if found else time.time() - 3300, models=models)
    print("Gemini candidate models:", models)
    return models

async def gemini(prompt: str = None, history: List[dict] = None, system: str = "", json_mode=False, fast=True):
    contents = history or [{"role": "user", "parts": [{"text": prompt}]}]
    body = {"contents": contents}
    if system: body["systemInstruction"] = {"parts": [{"text": system}]}
    if json_mode: body["generationConfig"] = {"responseMimeType": "application/json"}
    import asyncio
    r = None
    models = await candidate_models()
    if fast:  # lite models answer much faster; fall back to the full models if they are unavailable
        models = [m for m in models if "lite" in m] + [m for m in models if "lite" not in m]
    models = models[:4]
    deadline = time.time() + 55
    for attempt in range(2):
        for model in models:
            if time.time() > deadline: break
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
            try:
                async with httpx.AsyncClient(timeout=45) as c:
                    payload = body if "2.5" not in model else {**body, "generationConfig": {**body.get("generationConfig", {}), "thinkingConfig": {"thinkingBudget": 0}}}
                    r = await c.post(url, params={"key": GEMINI_API_KEY}, json=payload)
            except httpx.HTTPError:
                r = None; continue
            if r.status_code not in RETRY_CODES: break
            print("Gemini retry", model, r.status_code)
        else:
            await asyncio.sleep(2 * (attempt + 1)); continue
        break
    if r is None:
        raise HTTPException(502, "Cannot reach the AI service. Please try again.")
    if r.status_code != 200:
        print("Gemini error", r.status_code, r.text[:300])
        busy = r.status_code in RETRY_CODES
        raise HTTPException(503 if busy else 502, "The AI is busy right now. Please try again in a moment." if busy else "AI service error. Please try again.")
    try:
        text = r.json()["candidates"][0]["content"]["parts"][0]["text"]
    except (KeyError, IndexError):
        raise HTTPException(502, "AI returned no content.")
    if json_mode:
        try: return json.loads(text)
        except json.JSONDecodeError: raise HTTPException(502, "AI returned malformed data.")
    return text

# ---------- schemas ----------
class RegisterIn(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)

class LoginIn(BaseModel):
    email: EmailStr
    password: str

class GoogleIn(BaseModel):
    id_token: str

class ProfileIn(BaseModel):
    name: Optional[str] = Field(None, max_length=100)
    education_level: Optional[str] = None
    preferred_subjects: Optional[List[str]] = None
    avatar_url: Optional[str] = None
    settings: Optional[dict] = None

class PasswordIn(BaseModel):
    old_password: str
    new_password: str = Field(min_length=8, max_length=128)

class SummarizeIn(BaseModel):
    text: str = Field(default="", max_length=60000)
    topic: str = Field(default="", max_length=200)
    mode: str = Field(pattern="^(short|detailed|bullets|chapters|definitions|key_concepts|revision)$")

class QuizIn(BaseModel):
    source_text: str = Field(default="", max_length=30000)
    topic: str = Field(default="", max_length=200)
    subject: str = ""
    difficulty: str = Field(default="medium", pattern="^(easy|medium|hard)$")
    count: int = Field(default=5, ge=1, le=30)
    types: List[str] = ["mcq"]  # mcq, true_false, fill_blank, short_answer

class ExplainIn(BaseModel):
    topic: str = Field(min_length=1, max_length=300)
    subject: str = ""
    level: str = Field(default="beginner", pattern="^(beginner|intermediate|advanced)$")
    style: str = "simple"  # simple|step_by_step|examples|key_points|terminology|pros_cons|practice
    followup: str = ""

class PlanIn(BaseModel):
    subjects: List[dict]  # [{name, topics:[...], exam_date, weak:bool}]
    daily_hours: float = Field(gt=0, le=16)
    goals: str = ""
    horizon: str = Field(default="weekly", pattern="^(daily|weekly)$")

class ChatIn(BaseModel):
    conversation_id: Optional[int] = None
    message: str = Field(min_length=1, max_length=8000)

class SaveIn(BaseModel):
    kind: str = Field(pattern="^(summary|quiz|result|concept|plan)$")
    title: str = Field(max_length=200)
    subject: str = ""
    content: dict

class TimeIn(BaseModel):
    module: str
    minutes: int = Field(ge=1, le=600)

# ---------- app ----------
app = FastAPI(title="Learnova API")
app.add_middleware(CORSMiddleware, allow_origins=[FRONTEND_ORIGIN], allow_credentials=True,
                   allow_methods=["*"], allow_headers=["*"])

@app.api_route("/", methods=["GET", "HEAD"], include_in_schema=False)
def root(): return {"name": "Learnova API", "docs": "/docs", "health": "/health"}

@app.get("/health")
def health(): return {"ok": True}

def auth_response(user, db):
    log(db, user.id, "login")
    return {"token": make_token(user.id), "user": user_out(user)}

def user_out(u: User):
    return {"id": u.id, "name": u.name, "email": u.email, "education_level": u.education_level,
            "preferred_subjects": u.preferred_subjects or [], "avatar_url": u.avatar_url, "settings": u.settings or {}, "email_verified": bool(u.email_verified)}

# ----- auth -----
@app.post("/auth/register", dependencies=[Depends(RL_AUTH)])
def register(b: RegisterIn, db: Session = Depends(get_db)):
    if db.query(User).filter_by(email=b.email.lower()).first():
        raise HTTPException(409, "An account with this email already exists")
    u = User(name=b.name.strip(), email=b.email.lower(), password_hash=pwd.hash(b.password), email_verified=False)
    db.add(u); db.commit(); db.refresh(u)
    try: send_verification(u)
    except Exception as e: print("verification email failed:", e)
    return auth_response(u, db)

@app.post("/auth/login", dependencies=[Depends(RL_AUTH)])
def login(b: LoginIn, db: Session = Depends(get_db)):
    u = db.query(User).filter_by(email=b.email.lower()).first()
    if not u or not u.password_hash or not pwd.verify(b.password, u.password_hash):
        raise HTTPException(401, "Incorrect email or password")
    return auth_response(u, db)

@app.post("/auth/google", dependencies=[Depends(RL_AUTH)])
def google_login(b: GoogleIn, db: Session = Depends(get_db)):
    if not GOOGLE_CLIENT_ID:
        raise HTTPException(503, "Google sign-in is not configured on the server")
    try:
        from google.oauth2 import id_token
        from google.auth.transport import requests as greq
        info = id_token.verify_oauth2_token(b.id_token, greq.Request(), GOOGLE_CLIENT_ID, clock_skew_in_seconds=10)
    except Exception as e:
        print("Google verify failed:", type(e).__name__, e)
        raise HTTPException(401, "Google sign-in failed")
    u = db.query(User).filter_by(email=info["email"].lower()).first()
    if not u:
        u = User(name=info.get("name", "Student"), email=info["email"].lower(), avatar_url=info.get("picture", ""), email_verified=True)
        db.add(u); db.commit(); db.refresh(u)
    elif not u.email_verified:
        u.email_verified = True; db.commit()
    return auth_response(u, db)

@app.post("/auth/logout")
def logout(u: User = Depends(current_user), db: Session = Depends(get_db)):
    log(db, u.id, "logout"); return {"ok": True}

# Forgot password: issue a short-lived reset token. Wire the emailing step to your provider (SMTP/SendGrid).
class ForgotIn(BaseModel):
    email: EmailStr

class ResetIn(BaseModel):
    token: str
    new_password: str = Field(min_length=8, max_length=128)

@app.post("/auth/forgot-password", dependencies=[Depends(RL_AUTH)])
def forgot_password(b: ForgotIn, db: Session = Depends(get_db)):
    u = db.query(User).filter_by(email=b.email.lower()).first()
    if u:
        exp = dt.datetime.utcnow() + dt.timedelta(minutes=30)
        token = jwt.encode({"sub": str(u.id), "purpose": "reset", "exp": exp}, JWT_SECRET, algorithm="HS256")
        try: send_email(u.email, "Reset your Learnova password", f"Open this link within 30 minutes to choose a new password:\n{FRONTEND_ORIGIN}/reset?token={token}\n\nIf you didn't ask for this, ignore this email.")
        except Exception as e: print("email failed:", e)
    return {"ok": True}  # same response whether or not the account exists

@app.post("/auth/reset-password", dependencies=[Depends(RL_AUTH)])
def reset_password(b: ResetIn, db: Session = Depends(get_db)):
    try:
        p = jwt.decode(b.token, JWT_SECRET, algorithms=["HS256"])
        assert p.get("purpose") == "reset"
    except Exception:
        raise HTTPException(400, "Reset link is invalid or expired")
    u = db.get(User, int(p["sub"]))
    u.password_hash = pwd.hash(b.new_password); u.email_verified = True; db.commit()
    return {"ok": True}

# ----- profile -----
@app.get("/me")
def me(u: User = Depends(current_user)): return user_out(u)

@app.put("/me")
def update_me(b: ProfileIn, u: User = Depends(current_user), db: Session = Depends(get_db)):
    for k, v in b.model_dump(exclude_none=True).items(): setattr(u, k, v)
    db.commit(); return user_out(u)

@app.post("/me/password")
def change_password(b: PasswordIn, u: User = Depends(current_user), db: Session = Depends(get_db)):
    if not u.password_hash or not pwd.verify(b.old_password, u.password_hash):
        raise HTTPException(400, "Current password is incorrect")
    u.password_hash = pwd.hash(b.new_password); db.commit(); return {"ok": True}

# ----- AI tools (each returns generated content; client saves via /library) -----
MODE_PROMPTS = {
    "short": "Write a concise summary (under 150 words).",
    "detailed": "Write a detailed, well-structured summary with headings.",
    "bullets": "Summarize as clear bullet points.",
    "chapters": "Split the material into chapters/sections and summarize each under its own heading.",
    "definitions": "Extract all important definitions as 'Term: definition' pairs.",
    "key_concepts": "List and briefly explain the key concepts, marking the most important ones in bold.",
    "revision": "Create compact revision notes: key facts, formulas, and likely exam points.",
}

@app.post("/ai/summarize", dependencies=[Depends(RL_AI)])
async def summarize(b: SummarizeIn, u: User = Depends(current_user), db: Session = Depends(get_db)):
    check_quota(db, u)
    src = b.text.strip() or b.topic.strip()
    if not src: raise HTTPException(422, "Provide text or a topic")
    intro = "Study material:" if b.text.strip() else "Subject/topic (use your knowledge):"
    out = await gemini(f"{MODE_PROMPTS[b.mode]}\nWrite in Markdown for a student.\n\n{intro}\n{src}")
    log(db, u.id, "summary", "summarizer", mode=b.mode)
    return {"summary": out}

@app.post("/ai/quiz", dependencies=[Depends(RL_AI)])
async def make_quiz(b: QuizIn, u: User = Depends(current_user), db: Session = Depends(get_db)):
    check_quota(db, u)
    src = b.source_text.strip() or b.topic.strip()
    if not src: raise HTTPException(422, "Provide notes or a topic")
    prompt = (f"Create a {b.difficulty} quiz of exactly {b.count} questions. Subject: {b.subject or 'general'}. "
              f"Allowed question types: {', '.join(b.types)}. Base it on: {src}\n"
              'Return JSON: {"questions":[{"type":"mcq|true_false|fill_blank|short_answer","question":str,'
              '"options":[str] (mcq only),"answer":str,"explanation":str}]}')
    data = await gemini(prompt, json_mode=True)
    log(db, u.id, "quiz_generated", "quiz", subject=b.subject)
    return data

@app.post("/ai/explain", dependencies=[Depends(RL_AI)])
async def explain(b: ExplainIn, u: User = Depends(current_user), db: Session = Depends(get_db)):
    check_quota(db, u)
    styles = {"simple": "in simple English", "step_by_step": "step by step", "examples": "with real-world examples",
              "key_points": "as key points", "terminology": "focusing on explaining difficult terminology",
              "pros_cons": "including advantages and disadvantages", "practice": "followed by 5 practice questions"}
    p = (f"Explain '{b.topic}' ({b.subject or 'general'}) at a {b.level} level, {styles.get(b.style, 'clearly')}. "
         "Be student-friendly. Use Markdown, and write maths in LaTeX ($...$).")
    if b.followup: p += f"\nThe student also asks: {b.followup}"
    out = await gemini(p)
    log(db, u.id, "concept", "explainer", topic=b.topic)
    return {"explanation": out}

@app.post("/ai/plan", dependencies=[Depends(RL_AI)])
async def plan(b: PlanIn, u: User = Depends(current_user), db: Session = Depends(get_db)):
    check_quota(db, u)
    p = (f"Create a {b.horizon} study plan. Daily hours: {b.daily_hours}. Goals: {b.goals or 'none'}. "
         f"Today is {dt.date.today()}. Subjects: {json.dumps(b.subjects)}. Give weak subjects more time, include "
         "revision sessions before exams and short breaks.\n"
         'Return JSON: {"allocation":[{"subject":str,"hours":number}],'
         '"tasks":[{"date":"YYYY-MM-DD","start":"HH:MM","minutes":int,"subject":str,"topic":str,"type":"study|revision|break"}]}')
    data = await gemini(p, json_mode=True)
    for i, t in enumerate(data.get("tasks", [])): t["id"] = i; t["done"] = False
    log(db, u.id, "plan", "planner")
    return data

# ----- chat -----
@app.post("/chat", dependencies=[Depends(RL_AI)])
async def chat(b: ChatIn, u: User = Depends(current_user), db: Session = Depends(get_db)):
    check_quota(db, u)
    if b.conversation_id:
        conv = db.query(Conversation).filter_by(id=b.conversation_id, user_id=u.id).first()
        if not conv: raise HTTPException(404, "Conversation not found")
    else:
        conv = Conversation(user_id=u.id, title=b.message[:60]); db.add(conv); db.commit(); db.refresh(conv)
    prior = db.query(Message).filter_by(conversation_id=conv.id).order_by(Message.id).all()[-20:]
    history = [{"role": m.role, "parts": [{"text": m.text}]} for m in prior]
    history.append({"role": "user", "parts": [{"text": b.message}]})
    reply = await gemini(history=history, system=TUTOR_SYSTEM)
    db.add_all([Message(conversation_id=conv.id, role="user", text=b.message),
                Message(conversation_id=conv.id, role="model", text=reply)]); db.commit()
    log(db, u.id, "chat", "chat")
    return {"conversation_id": conv.id, "reply": reply}

@app.get("/chat/conversations")
def conversations(u: User = Depends(current_user), db: Session = Depends(get_db)):
    rows = db.query(Conversation).filter_by(user_id=u.id).order_by(Conversation.id.desc()).all()
    return [{"id": c.id, "title": c.title, "created_at": c.created_at} for c in rows]

@app.get("/chat/conversations/{cid}")
def conversation(cid: int, u: User = Depends(current_user), db: Session = Depends(get_db)):
    c = db.query(Conversation).filter_by(id=cid, user_id=u.id).first()
    if not c: raise HTTPException(404, "Not found")
    ms = db.query(Message).filter_by(conversation_id=cid).order_by(Message.id).all()
    return {"id": c.id, "title": c.title, "messages": [{"role": m.role, "text": m.text} for m in ms]}

@app.delete("/chat/conversations/{cid}")
def delete_conversation(cid: int, u: User = Depends(current_user), db: Session = Depends(get_db)):
    c = db.query(Conversation).filter_by(id=cid, user_id=u.id).first()
    if not c: raise HTTPException(404, "Not found")
    db.query(Message).filter_by(conversation_id=cid).delete(); db.delete(c); db.commit()
    return {"ok": True}

# ----- library -----
@app.post("/library")
def save_item(b: SaveIn, u: User = Depends(current_user), db: Session = Depends(get_db)):
    it = Item(user_id=u.id, kind=b.kind, title=b.title, subject=b.subject, content=b.content)
    db.add(it); db.commit(); db.refresh(it)
    if b.kind == "result":
        log(db, u.id, "quiz_result", "quiz", score=b.content.get("percentage"), subject=b.subject)
    return {"id": it.id}

@app.get("/library")
def list_items(kind: Optional[str] = None, q: Optional[str] = None,
               u: User = Depends(current_user), db: Session = Depends(get_db)):
    qs = db.query(Item).filter_by(user_id=u.id)
    if kind: qs = qs.filter_by(kind=kind)
    if q: qs = qs.filter(Item.title.ilike(f"%{q}%"))
    return [{"id": i.id, "kind": i.kind, "title": i.title, "subject": i.subject,
             "content": i.content, "created_at": i.created_at} for i in qs.order_by(Item.id.desc())]

@app.put("/library/{iid}")  # also used to tick off study-plan tasks / rename
def update_item(iid: int, b: SaveIn, u: User = Depends(current_user), db: Session = Depends(get_db)):
    it = db.query(Item).filter_by(id=iid, user_id=u.id).first()
    if not it: raise HTTPException(404, "Not found")
    it.title, it.subject, it.content = b.title, b.subject, b.content; db.commit()
    return {"ok": True}

@app.delete("/library/{iid}")
def delete_item(iid: int, u: User = Depends(current_user), db: Session = Depends(get_db)):
    it = db.query(Item).filter_by(id=iid, user_id=u.id).first()
    if not it: raise HTTPException(404, "Not found")
    db.delete(it); db.commit(); return {"ok": True}

# ----- activity & analytics -----
@app.post("/activity/time")
def track_time(b: TimeIn, u: User = Depends(current_user), db: Session = Depends(get_db)):
    log(db, u.id, "study_time", b.module, minutes=b.minutes); return {"ok": True}

@app.get("/activity")
def activity(limit: int = 50, u: User = Depends(current_user), db: Session = Depends(get_db)):
    rows = db.query(Activity).filter_by(user_id=u.id).order_by(Activity.id.desc()).limit(min(limit, 200)).all()
    return [{"type": a.type, "module": a.module, "minutes": a.minutes, "meta": a.meta, "at": a.created_at} for a in rows]

@app.get("/analytics")
def analytics(u: User = Depends(current_user), db: Session = Depends(get_db)):
    acts = db.query(Activity).filter_by(user_id=u.id).all()
    today = dt.date.today()
    days = {a.created_at.date() for a in acts}
    streak, d = 0, today if today in days else today - dt.timedelta(days=1)
    while d in days: streak += 1; d -= dt.timedelta(days=1)
    week = [{"date": str(today - dt.timedelta(days=i)),
             "minutes": sum(a.minutes for a in acts if a.created_at.date() == today - dt.timedelta(days=i))}
            for i in range(6, -1, -1)]
    by_module = {}
    for a in acts:
        if a.minutes: by_module[a.module] = by_module.get(a.module, 0) + a.minutes
    results = db.query(Item).filter_by(user_id=u.id, kind="result").order_by(Item.id).all()
    scores = [float(r.content.get("percentage", 0)) for r in results]
    by_subject = {}
    for r in results: by_subject.setdefault(r.subject or "General", []).append(float(r.content.get("percentage", 0)))
    count = lambda t: sum(1 for a in acts if a.type == t)
    return {
        "total_study_hours": round(sum(a.minutes for a in acts) / 60, 1),
        "summaries": count("summary"), "quizzes_completed": len(results),
        "avg_quiz_score": round(sum(scores) / len(scores), 1) if scores else 0,
        "streak_days": streak, "concepts_explored": count("concept"),
        "weekly_activity": week, "time_by_module": by_module,
        "quiz_scores": [{"date": r.created_at.date().isoformat(), "score": s} for r, s in zip(results, scores)],
        "subject_performance": {k: round(sum(v) / len(v), 1) for k, v in by_subject.items()},
        "login_history": [{"type": a.type, "at": a.created_at} for a in acts if a.type in ("login", "logout")][-20:],
    }

# ----- file text extraction (PDF / DOCX / TXT) -----
from fastapi import UploadFile, File
import io

@app.post("/extract")
async def extract(file: UploadFile = File(...), u: User = Depends(current_user)):
    data = await file.read()
    if len(data) > 10 * 1024 * 1024: raise HTTPException(413, "File too large (max 10 MB)")
    name = (file.filename or "").lower()
    try:
        if name.endswith(".pdf"):
            from pypdf import PdfReader
            text = "\n".join((p.extract_text() or "") for p in PdfReader(io.BytesIO(data)).pages)
        elif name.endswith(".docx"):
            from docx import Document
            text = "\n".join(p.text for p in Document(io.BytesIO(data)).paragraphs)
        elif name.endswith(".txt"):
            text = data.decode("utf-8", errors="ignore")
        else:
            raise HTTPException(415, "Upload a PDF, DOCX or TXT file")
    except HTTPException: raise
    except Exception:
        raise HTTPException(422, "Could not read that file")
    if not text.strip(): raise HTTPException(422, "No readable text found in the file")
    return {"text": text[:60000]}

# ----- monthly report -----
import calendar

@app.get("/analytics/monthly")
def monthly(year: int, month: int, u: User = Depends(current_user), db: Session = Depends(get_db)):
    if not (1 <= month <= 12 and 2000 <= year <= 2100):
        raise HTTPException(422, "Invalid month")
    start = dt.datetime(year, month, 1)
    end = dt.datetime(year + (month == 12), month % 12 + 1, 1)
    pstart = dt.datetime(year - (month == 1), (month - 2) % 12 + 1, 1)

    def gather(a, b):
        acts = db.query(Activity).filter(Activity.user_id == u.id, Activity.created_at >= a, Activity.created_at < b).all()
        res = db.query(Item).filter(Item.user_id == u.id, Item.kind == "result", Item.created_at >= a, Item.created_at < b).all()
        scores = [float(r.content.get("percentage", 0)) for r in res]
        return acts, res, {
            "minutes": sum(x.minutes for x in acts),
            "summaries": sum(1 for x in acts if x.type == "summary"),
            "concepts": sum(1 for x in acts if x.type == "concept"),
            "quizzes": len(res),
            "avg_score": round(sum(scores) / len(scores), 1) if scores else 0,
            "active_days": len({x.created_at.date() for x in acts}),
        }
    acts, res, cur = gather(start, end)
    _, _, prev = gather(pstart, start)
    ndays = calendar.monthrange(year, month)[1]
    daily = [{"day": d, "minutes": sum(x.minutes for x in acts if x.created_at.day == d)} for d in range(1, ndays + 1)]
    by_module, by_subject = {}, {}
    for x in acts:
        if x.minutes: by_module[x.module] = by_module.get(x.module, 0) + x.minutes
    for r in res:
        by_subject.setdefault(r.subject or "General", []).append(float(r.content.get("percentage", 0)))
    return {"current": cur, "previous": prev, "daily": daily, "by_module": by_module,
            "by_subject": {k: round(sum(v) / len(v), 1) for k, v in by_subject.items()}}


# ----- library metadata (rename, subject, tags) -----
class MetaIn(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=200)
    subject: Optional[str] = Field(None, max_length=100)
    tags: Optional[List[str]] = None

@app.patch("/library/{iid}")
def library_meta(iid: int, b: MetaIn, u: User = Depends(current_user), db: Session = Depends(get_db)):
    it = db.query(Item).filter_by(id=iid, user_id=u.id).first()
    if not it: raise HTTPException(404, "Not found")
    if b.title is not None: it.title = b.title.strip()
    if b.subject is not None: it.subject = b.subject.strip()
    if b.tags is not None:
        c = dict(it.content or {}); c["_tags"] = [t.strip()[:30] for t in b.tags if t.strip()][:10]; it.content = c
    db.commit(); return {"ok": True}

# ----- AI grading for short-answer / fill-in questions -----
class GradeIn(BaseModel):
    items: List[dict] = Field(max_length=30)

@app.post("/ai/grade", dependencies=[Depends(RL_AI)])
async def grade(b: GradeIn, u: User = Depends(current_user)):
    prompt = ("Each item has a question, the model answer and the student's answer. Decide if the student's answer is correct "
              "in meaning (ignore spelling and phrasing). Return JSON {\"correct\":[true or false for each item, in order]}.\n" + json.dumps(b.items))
    data = await gemini(prompt, json_mode=True)
    c = [bool(x) for x in data.get("correct", [])]
    return {"correct": (c + [False] * len(b.items))[:len(b.items)]}

# ----- streaming chat (server-sent events) -----
def _sse(d): return f"data: {json.dumps(d)}\n\n"

@app.post("/chat/stream", dependencies=[Depends(RL_AI)])
async def chat_stream(b: ChatIn, u: User = Depends(current_user), db: Session = Depends(get_db)):
    check_quota(db, u)
    if b.conversation_id:
        conv = db.query(Conversation).filter_by(id=b.conversation_id, user_id=u.id).first()
        if not conv: raise HTTPException(404, "Conversation not found")
    else:
        conv = Conversation(user_id=u.id, title=b.message[:60]); db.add(conv); db.commit(); db.refresh(conv)
    cid, uid = conv.id, u.id
    prior = db.query(Message).filter_by(conversation_id=cid).order_by(Message.id).all()[-20:]
    history = [{"role": m.role, "parts": [{"text": m.text}]} for m in prior] + [{"role": "user", "parts": [{"text": b.message}]}]
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:streamGenerateContent"

    async def gen():
        yield _sse({"cid": cid})
        full = ""
        try:
            async with httpx.AsyncClient(timeout=httpx.Timeout(30.0, connect=10.0)) as c:
                ok = False
                models = await candidate_models()
                models = ([m for m in models if "lite" in m] + [m for m in models if "lite" not in m])[:4]  # lite models answer fastest
                for model in models:
                    u = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:streamGenerateContent"
                    async with c.stream("POST", u, params={"key": GEMINI_API_KEY, "alt": "sse"},
                                        json={"contents": history, "systemInstruction": {"parts": [{"text": TUTOR_SYSTEM}]}}) as r:
                        if r.status_code in RETRY_CODES:
                            print("Gemini stream retry", model, r.status_code); continue
                        if r.status_code != 200:
                            print("Gemini stream error", r.status_code, (await r.aread())[:300])
                            yield _sse({"error": "AI service error. Please try again."}); return
                        ok = True
                        async for line in r.aiter_lines():
                            if not line.startswith("data: "): continue
                            try: t = json.loads(line[6:])["candidates"][0]["content"]["parts"][0]["text"]
                            except (KeyError, IndexError, json.JSONDecodeError): continue
                            full += t; yield _sse({"t": t})
                    break
                if not ok:  # streaming unavailable on every model: fall back to a normal (non-streamed) call
                    try:
                        full = await gemini(history=history, system=TUTOR_SYSTEM)
                        yield _sse({"t": full})
                    except HTTPException as e:
                        yield _sse({"error": e.detail}); return
        except httpx.HTTPError as e:
            print("Gemini stream connection error:", type(e).__name__)
            if not full:
                try:
                    full = await gemini(history=history, system=TUTOR_SYSTEM)
                    yield _sse({"t": full})
                except HTTPException as e2:
                    yield _sse({"error": e2.detail})
        except Exception as e:
            print("chat stream failed:", type(e).__name__, e)
            if not full: yield _sse({"error": "The chat hit an unexpected error. Please try again."})
        if full:
            s2 = SessionLocal()
            try:
                s2.add_all([Message(conversation_id=cid, role="user", text=b.message), Message(conversation_id=cid, role="model", text=full)])
                s2.add(Activity(user_id=uid, type="chat", module="chat", minutes=0, meta={})); s2.commit()
            finally: s2.close()
    return StreamingResponse(gen(), media_type="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


# ----- usage, data export, account deletion -----
@app.get("/me/usage")
def my_usage(u: User = Depends(current_user), db: Session = Depends(get_db)):
    return {"used": ai_used_today(db, u.id), "limit": AI_DAILY_LIMIT}

@app.get("/me/export")
def export_me(u: User = Depends(current_user), db: Session = Depends(get_db)):
    convs = db.query(Conversation).filter_by(user_id=u.id).all()
    return {
        "profile": user_out(u),
        "library": [{"kind": i.kind, "title": i.title, "subject": i.subject, "content": i.content, "created_at": str(i.created_at)} for i in db.query(Item).filter_by(user_id=u.id)],
        "chats": [{"title": c.title, "messages": [{"role": m.role, "text": m.text} for m in db.query(Message).filter_by(conversation_id=c.id).order_by(Message.id)]} for c in convs],
        "activity": [{"type": a.type, "module": a.module, "minutes": a.minutes, "at": str(a.created_at)} for a in db.query(Activity).filter_by(user_id=u.id)],
    }

class DeleteIn(BaseModel):
    confirm: str

@app.delete("/me")
def delete_me(b: DeleteIn, u: User = Depends(current_user), db: Session = Depends(get_db)):
    if b.confirm != "DELETE": raise HTTPException(400, "Type DELETE to confirm")
    cids = [c.id for c in db.query(Conversation).filter_by(user_id=u.id)]
    if cids: db.query(Message).filter(Message.conversation_id.in_(cids)).delete(synchronize_session=False)
    db.query(Conversation).filter_by(user_id=u.id).delete()
    db.query(Item).filter_by(user_id=u.id).delete()
    db.query(Activity).filter_by(user_id=u.id).delete()
    db.delete(u); db.commit()
    return {"ok": True}


# ----- email verification endpoints -----
class VerifyIn(BaseModel):
    token: str

@app.post("/auth/verify", dependencies=[Depends(RL_AUTH)])
def verify_email(b: VerifyIn, db: Session = Depends(get_db)):
    try:
        p = jwt.decode(b.token, JWT_SECRET, algorithms=["HS256"]); assert p.get("purpose") == "verify"
        u = db.get(User, int(p["sub"])); assert u
    except Exception:
        raise HTTPException(400, "This verification link is invalid or has expired")
    u.email_verified = True; db.commit()
    return {"ok": True}

@app.post("/auth/resend-verification", dependencies=[Depends(RL_AUTH)])
def resend_verification(u: User = Depends(current_user)):
    if not u.email_verified:
        try: send_verification(u)
        except Exception as e:
            print("verification email failed:", e); raise HTTPException(502, "Could not send the email. Please try again later.")
    return {"ok": True}

# ----- feedback -----
class FeedbackIn(BaseModel):
    message: str = Field(min_length=5, max_length=2000)
    page: str = Field(default="", max_length=200)

@app.post("/feedback", dependencies=[Depends(rate_limit("feedback", 5, 600))])
def send_feedback(b: FeedbackIn, u: User = Depends(current_user), db: Session = Depends(get_db)):
    db.add(Feedback(user_id=u.id, email=u.email, page=b.page, message=b.message.strip())); db.commit()
    to = os.getenv("FEEDBACK_TO")
    if to:
        try: send_email(to, "Learnova feedback from " + u.email, f"Page: {b.page}\n\n{b.message}")
        except Exception as e: print("feedback email failed:", e)
    return {"ok": True}


# ----- public contact form (works without logging in) -----
class ContactIn(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    email: EmailStr
    message: str = Field(min_length=5, max_length=2000)

@app.post("/contact", dependencies=[Depends(rate_limit("contact", 5, 600))])
def contact(b: ContactIn, db: Session = Depends(get_db)):
    db.add(Feedback(user_id=None, email=b.email.lower(), page=("contact: " + b.name)[:200], message=b.message.strip())); db.commit()
    to = os.getenv("FEEDBACK_TO")
    if to:
        try: send_email(to, f"Learnova message from {b.name}", f"From: {b.name} <{b.email}>\n\n{b.message}")
        except Exception as e: print("contact email failed:", e)
    return {"ok": True}

# ----- single-service deployment: serve the built website and mount the API under /api -----
from pathlib import Path
from fastapi.responses import FileResponse

DIST = Path(__file__).resolve().parent.parent / "frontend" / "dist"
server = FastAPI(title="Learnova")
server.mount("/api", app)          # the API (docs at /api/docs)

@server.get("/health")
def server_health(): return {"ok": True}

if (DIST / "index.html").exists():
    if (DIST / "assets").exists():
        from fastapi.staticfiles import StaticFiles
        server.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")

    @server.api_route("/{path:path}", methods=["GET", "HEAD"], include_in_schema=False)
    def spa(path: str):
        f = (DIST / path).resolve()
        if path and f.is_file() and DIST.resolve() in f.parents:
            return FileResponse(f)
        return FileResponse(DIST / "index.html", headers={"Cache-Control": "no-cache"})  # React handles the page route
