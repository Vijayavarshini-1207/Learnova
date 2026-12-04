import os, tempfile
os.environ.update(JWT_SECRET="test-secret", GEMINI_API_KEY="x", DATABASE_URL="sqlite:///" + os.path.join(tempfile.mkdtemp(), "t.db"))
from fastapi.testclient import TestClient
import main

client = TestClient(main.app)

import pytest
@pytest.fixture(autouse=True)
def reset_rate_limits():
    main._hits.clear()

def signup(email):
    r = client.post("/auth/register", json={"name": "Test", "email": email, "password": "password123"})
    assert r.status_code == 200, r.text
    return {"Authorization": "Bearer " + r.json()["token"]}

def test_register_login_and_me():
    h = signup("a@example.com")
    assert client.get("/me", headers=h).json()["email"] == "a@example.com"
    assert client.post("/auth/login", json={"email": "a@example.com", "password": "wrong-pass"}).status_code == 401
    assert client.post("/auth/login", json={"email": "a@example.com", "password": "password123"}).status_code == 200

def test_requires_auth():
    assert client.get("/library").status_code in (401, 403)

def test_user_data_isolation():
    a, b = signup("iso1@example.com"), signup("iso2@example.com")
    item = client.post("/library", headers=a, json={"kind": "summary", "title": "Mine", "content": {"summary": "x"}}).json()["id"]
    assert client.get("/library", headers=b).json() == []
    assert client.delete(f"/library/{item}", headers=b).status_code == 404
    assert client.patch(f"/library/{item}", headers=b, json={"title": "Hacked"}).status_code == 404
    assert len(client.get("/library", headers=a).json()) == 1

def test_library_rename_and_tags():
    h = signup("meta@example.com")
    i = client.post("/library", headers=h, json={"kind": "quiz", "title": "Old", "content": {"questions": []}}).json()["id"]
    assert client.patch(f"/library/{i}", headers=h, json={"title": "New", "subject": "Math", "tags": ["exam", "ch1"]}).status_code == 200
    row = client.get("/library", headers=h).json()[0]
    assert row["title"] == "New" and row["subject"] == "Math" and row["content"]["_tags"] == ["exam", "ch1"]

def test_ai_endpoint_with_mocked_gemini(monkeypatch):
    async def fake(*a, **k): return "Mock summary"
    monkeypatch.setattr(main, "gemini", fake)
    h = signup("ai@example.com")
    r = client.post("/ai/summarize", headers=h, json={"text": "Photosynthesis", "mode": "short"})
    assert r.status_code == 200 and r.json()["summary"] == "Mock summary"
    assert client.post("/ai/summarize", headers=h, json={"text": "", "topic": "", "mode": "short"}).status_code == 422

def test_monthly_report_shape():
    h = signup("m@example.com")
    r = client.get("/analytics/monthly?year=2026&month=11", headers=h).json()
    assert len(r["daily"]) == 30 and "current" in r and "previous" in r
    assert client.get("/analytics/monthly?year=2026&month=13", headers=h).status_code == 422


def test_daily_ai_limit(monkeypatch):
    async def fake(*a, **k): return "ok"
    monkeypatch.setattr(main, "gemini", fake)
    monkeypatch.setattr(main, "AI_DAILY_LIMIT", 1)
    h = signup("limit@example.com")
    body = {"text": "x", "mode": "short"}
    assert client.post("/ai/summarize", headers=h, json=body).status_code == 200
    assert client.post("/ai/summarize", headers=h, json=body).status_code == 429

def test_delete_account_removes_data():
    h = signup("gone@example.com")
    client.post("/library", headers=h, json={"kind": "summary", "title": "T", "content": {}})
    assert client.request("DELETE", "/me", headers=h, json={"confirm": "nope"}).status_code == 400
    assert client.request("DELETE", "/me", headers=h, json={"confirm": "DELETE"}).status_code == 200
    assert client.get("/me", headers=h).status_code == 401


def test_email_verification_flow(monkeypatch):
    async def fake(*a, **k): return "ok"
    monkeypatch.setattr(main, "gemini", fake)
    monkeypatch.setenv("REQUIRE_EMAIL_VERIFICATION", "true")
    monkeypatch.setattr(main, "send_email", lambda *a, **k: None)
    r = client.post("/auth/register", json={"name": "V", "email": "v@example.com", "password": "password123"}).json()
    h = {"Authorization": "Bearer " + r["token"]}
    assert r["user"]["email_verified"] is False
    assert client.post("/ai/summarize", headers=h, json={"text": "x", "mode": "short"}).status_code == 403
    import datetime as dt
    tok = main.jwt.encode({"sub": str(r["user"]["id"]), "purpose": "verify", "exp": dt.datetime.utcnow() + dt.timedelta(hours=1)}, main.JWT_SECRET, algorithm="HS256")
    assert client.post("/auth/verify", json={"token": tok}).status_code == 200
    assert client.post("/ai/summarize", headers=h, json={"text": "x", "mode": "short"}).status_code == 200
    assert client.post("/auth/verify", json={"token": "garbage"}).status_code == 400

def test_feedback_saved():
    h = signup("fb@example.com")
    assert client.post("/feedback", headers=h, json={"message": "Great app!", "page": "/"}).status_code == 200
    assert client.post("/feedback", headers=h, json={"message": "no"}).status_code == 422


def test_single_service_routes():
    both = TestClient(main.server)
    assert both.get("/health").json() == {"ok": True}
    assert both.get("/api/health").json() == {"ok": True}
    assert both.post("/api/auth/login", json={"email": "nobody@example.com", "password": "x"}).status_code == 401
