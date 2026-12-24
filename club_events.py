"""Club calendar, verified subscriptions and persistent mail queue."""

import json
import logging
import re
import secrets
import smtplib
import sqlite3
import ssl
import threading
import time
from contextlib import contextmanager
from datetime import datetime, timedelta
from email.message import EmailMessage

from flask import abort, request, send_from_directory, session

from settings import DATA, DB, IST

SMTP_FILE = DATA / "smtp.json"


@contextmanager
def database():
    db = sqlite3.connect(DB, timeout=10)
    db.row_factory = sqlite3.Row
    try:
        with db:
            yield db
    finally:
        db.close()


def mail_settings():
    try:
        settings = json.loads(SMTP_FILE.read_text(encoding="utf-8-sig"))
        if all(settings.get(k) for k in ("host", "port", "user", "password", "sender", "url")):
            return settings
    except (OSError, ValueError, AttributeError):
        pass
    return None


def deliver(row, cfg):
    message = EmailMessage()
    message["From"] = cfg["sender"]
    message["To"] = row["email"]
    link = cfg["url"].rstrip("/") + "/#"
    if row["kind"] == "verify":
        message["Subject"] = "Confirm AWS Student Builder Club event updates"
        message.set_content(
            "To subscribe to SATI Vidisha event emails, open this link and confirm:\n"
            + link
            + "confirm="
            + row["token"]
            + "\n\nIf you did not request this, ignore this email."
        )
    else:
        message["Subject"] = "AWS Student Builder Club | " + row["subject"]
        message.set_content(
            row["body"]
            + "\n\nEvents: "
            + link
            + "events\nUnsubscribe: "
            + link
            + "unsubscribe="
            + row["token"]
        )
    ctx = ssl.create_default_context()
    port = int(cfg["port"])
    with (
        smtplib.SMTP_SSL(cfg["host"], port, timeout=15, context=ctx)
        if port == 465
        else smtplib.SMTP(cfg["host"], port, timeout=15)
    ) as mail:
        if port != 465:
            mail.starttls(context=ctx)
        mail.login(cfg["user"], cfg["password"])
        mail.send_message(message)


def process_one(cfg):
    with database() as db:
        row = db.execute(
            """SELECT q.*,s.email,s.token FROM mail_queue q JOIN subscribers s ON q.subscriber=s.id
            WHERE q.status='pending' AND q.due<=? AND
            ((q.kind='verify' AND s.active=0) OR (q.kind='event' AND s.active=1))
            ORDER BY q.id LIMIT 1""",
            (time.time(),),
        ).fetchone()
    if not row:
        return False
    try:
        deliver(row, cfg)
        status = "accepted"
    except (OSError, ValueError, smtplib.SMTPException):
        status = "failed" if row["attempts"] >= 4 else "pending"
    with database() as db:
        db.execute(
            """UPDATE mail_queue SET status=?,attempts=attempts+1,due=?
                   WHERE id=? AND status='pending'""",
            (status, time.time() + 60 * 2 ** row["attempts"], row["id"]),
        )
    return True


def worker():
    while True:
        try:
            cfg = mail_settings()
            if cfg and process_one(cfg):
                time.sleep(1)
                continue
        except Exception:
            logging.getLogger(__name__).exception("Mail queue paused")
        time.sleep(5)


def setup(app, start_worker=True):
    password_file = DATA / "Admin-Key.txt"
    if not password_file.exists():
        password_file.write_text(secrets.token_urlsafe(24), encoding="ascii")
        password_file.chmod(0o600)
    app.secret_key = secrets.token_bytes(32)
    app.config.update(
        SESSION_COOKIE_SAMESITE="Strict",
        SESSION_COOKIE_HTTPONLY=True,
        PERMANENT_SESSION_LIFETIME=timedelta(hours=4),
    )
    with database() as db:
        db.executescript("""
        CREATE TABLE IF NOT EXISTS events(
          id INTEGER PRIMARY KEY, title TEXT, category TEXT, starts TEXT, duration INTEGER,
          venue TEXT, description TEXT, UNIQUE(title,starts));
        CREATE TABLE IF NOT EXISTS subscribers(
          id INTEGER PRIMARY KEY, email TEXT UNIQUE, token TEXT UNIQUE, active INTEGER, requested REAL);
        CREATE TABLE IF NOT EXISTS mail_queue(
          id INTEGER PRIMARY KEY, subscriber INTEGER, kind TEXT, subject TEXT, body TEXT,
          status TEXT DEFAULT 'pending', due REAL DEFAULT 0, attempts INTEGER DEFAULT 0,
          event_id INTEGER);
        """)
    if start_worker:
        threading.Thread(target=worker, daemon=True).start()

    register_routes(app, password_file)


def register_routes(app, password_file):
    @app.before_request
    def origin_check():
        upload = request.path == "/api/applications" and request.mimetype == "multipart/form-data"
        if request.method == "POST" and (
            request.headers.get("Origin") != request.host_url.rstrip("/")
            or not (request.is_json or upload)
        ):
            abort(403)
        if (
            request.path.startswith("/api/admin/")
            and request.path != "/api/admin/login"
            and not session.get("admin")
        ):
            abort(401)

    @app.after_request
    def headers(response):
        if request.path.startswith("/api/"):
            response.headers["Cache-Control"] = "no-store"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "no-referrer"
        return response

    register_admin_routes(app, password_file)
    register_subscriptions(app)
    register_event_editor(app)


def register_admin_routes(app, password_file):
    @app.get("/admin")
    def dashboard():
        return send_from_directory(app.root_path + "/site", "admin.html")

    @app.post("/api/admin/login")
    def login():
        key = request.json.get("key", "") if isinstance(request.json, dict) else ""
        actual = password_file.read_text(encoding="ascii").strip()
        if (
            not actual
            or not isinstance(key, str)
            or not secrets.compare_digest(key.strip().encode(), actual.encode())
        ):
            return {"error": "Invalid admin key."}, 401
        session.clear()
        session.permanent = True
        session["admin"] = True
        return {"ok": True}

    @app.post("/api/admin/logout")
    def logout():
        session.clear()
        return {"ok": True}

    @app.get("/api/events")
    def calendar():
        with database() as db:
            return {"events": [dict(r) for r in db.execute("SELECT * FROM events ORDER BY starts")]}

    @app.get("/api/admin/status")
    def status():
        with database() as db:
            counts = dict(db.execute("SELECT status,count(*) FROM mail_queue GROUP BY status"))
            return {
                "mail": bool(mail_settings()),
                "queue": counts,
                "subscribers": db.execute(
                    "SELECT count(*) FROM subscribers WHERE active=1"
                ).fetchone()[0],
                "waiting": db.execute("SELECT count(*) FROM subscribers WHERE active=0").fetchone()[
                    0
                ],
            }

    @app.post("/api/admin/retry")
    def retry():
        with database() as db:
            db.execute(
                "UPDATE mail_queue SET status='pending',due=0,attempts=0 WHERE status='failed'"
            )
        return {"ok": True}


def register_subscriptions(app):
    @app.post("/api/subscribe")
    def subscribe():
        email = request.json.get("email") if isinstance(request.json, dict) else None
        if not isinstance(email, str):
            abort(400)
        email = email.strip().lower()
        if len(email) > 254 or not re.fullmatch(
            r"[a-z0-9._%+\-]+@[a-z0-9\-]+(?:\.[a-z0-9\-]+)+", email
        ):
            return {"error": "Enter a valid email address."}, 400
        with database() as db:
            db.execute("BEGIN IMMEDIATE")
            old = db.execute("SELECT * FROM subscribers WHERE email=?", (email,)).fetchone()
            if not old or (not old["active"] and time.time() - old["requested"] > 600):
                db.execute(
                    """INSERT INTO subscribers(email,token,active,requested) VALUES (?,?,0,?)
                    ON CONFLICT(email) DO UPDATE SET requested=excluded.requested""",
                    (email, secrets.token_urlsafe(32), time.time()),
                )
                sub = db.execute("SELECT id FROM subscribers WHERE email=?", (email,)).fetchone()[0]
                db.execute(
                    "DELETE FROM mail_queue WHERE subscriber=? AND status!='accepted'", (sub,)
                )
                db.execute("INSERT INTO mail_queue(subscriber,kind) VALUES (?,'verify')", (sub,))
        return {"mail": bool(mail_settings())}

    @app.post("/api/subscription")
    def subscription():
        data = request.json
        if (
            not isinstance(data, dict)
            or not isinstance(data.get("token"), str)
            or data.get("action") not in ("confirm", "unsubscribe")
        ):
            abort(400)
        with database() as db:
            db.execute("BEGIN IMMEDIATE")
            sub = db.execute(
                "SELECT id FROM subscribers WHERE token=?", (data["token"],)
            ).fetchone()
            if not sub:
                return {"error": "This link is no longer valid."}, 400
            if data["action"] == "confirm":
                db.execute("UPDATE subscribers SET active=1 WHERE id=?", (sub[0],))
                db.execute(
                    "DELETE FROM mail_queue WHERE subscriber=? AND kind='verify' AND status!='accepted'",
                    (sub[0],),
                )
            else:
                db.execute("DELETE FROM mail_queue WHERE subscriber=?", (sub[0],))
                db.execute("DELETE FROM subscribers WHERE id=?", (sub[0],))
        return {"ok": True}


def register_event_editor(app):
    @app.post("/api/admin/events")
    def save():
        data = request.json
        if not isinstance(data, dict):
            abort(400)
        try:
            title, category, venue, description = (
                data[k].strip() for k in ("title", "category", "venue", "description")
            )
            start = datetime.strptime(data["date"] + "T" + data["time"], "%Y-%m-%dT%H:%M").replace(
                tzinfo=IST
            )
            duration = int(data["duration"])
            event_id = int(data.get("id") or 0)
            if not (
                title
                and venue
                and category
                and len(title) <= 90
                and len(venue) <= 120
                and len(category) <= 32
                and len(description) <= 650
                and all(x.isprintable() for x in (title, venue, category))
                and 10 <= duration <= 720
                and start > datetime.now(IST)
            ):
                raise ValueError
        except (KeyError, AttributeError, TypeError, ValueError):
            return {
                "error": "Enter a future date and time in IST, title, category, venue and valid duration."
            }, 400
        values = (title, category, start.strftime("%Y-%m-%dT%H:%M"), duration, venue, description)
        try:
            with database() as db:
                db.execute("BEGIN IMMEDIATE")
                if event_id:
                    old = db.execute("SELECT * FROM events WHERE id=?", (event_id,)).fetchone()
                    if not old:
                        abort(404)
                    if tuple(old)[1:] == values:
                        return {"message": "No changes. No new emails queued."}
                    db.execute(
                        "UPDATE events SET title=?,category=?,starts=?,duration=?,venue=?,description=? WHERE id=?",
                        (*values, event_id),
                    )
                    db.execute(
                        "DELETE FROM mail_queue WHERE event_id=? AND status!='accepted'",
                        (event_id,),
                    )
                    subject = "Updated event: " + title
                else:
                    event_id = db.execute(
                        "INSERT INTO events(title,category,starts,duration,venue,description) VALUES (?,?,?,?,?,?)",
                        values,
                    ).lastrowid
                    subject = "New event: " + title
                body = f"{subject}\n{category}\n{start:%d %b %Y, %I:%M %p} IST ({duration} min)\nVenue: {venue}\n\n{description}"
                count = db.execute(
                    """INSERT INTO mail_queue(subscriber,kind,subject,body,event_id)
                        SELECT id,'event',?,?,? FROM subscribers WHERE active=1""",
                    (subject, body, event_id),
                ).rowcount
                return {"message": f"Event saved. {count} email(s) queued."}
        except sqlite3.IntegrityError:
            return {"error": "An event with this title and time already exists."}, 409
