"""Local club application service. Only site/ is served over HTTP."""

import hashlib
import os
import re
import sqlite3
import sys
import threading
import time
import webbrowser
from contextlib import closing
from datetime import datetime
from pathlib import Path

from flask import Flask, request, send_from_directory
from waitress import serve
from werkzeug.exceptions import Conflict, RequestEntityTooLarge

import club_events
from settings import (
    DB,
    DOMAINS,
    EXCEL,
    IST,
    MAX_FORM,
    MAX_PDF,
    PORT,
    RESUMES,
    URL,
)
from workbook import export_applications

ROOT = Path(__file__).resolve().parent
lock = threading.Lock()
pending = threading.Event()
app = Flask(__name__, static_folder=None)
app.config.update(MAX_CONTENT_LENGTH=4096, TRUSTED_HOSTS=["127.0.0.1", "localhost"])


def sync_excel():
    try:
        export_applications()
        pending.clear()
    except Exception:
        if not pending.is_set():
            app.logger.exception("Excel update pending. Check file access and disk space.")
        pending.set()


def retry_export():
    while True:
        pending.wait()
        time.sleep(5)
        with lock:
            if pending.is_set():
                sync_excel()


def initialize():
    RESUMES.mkdir(mode=0o700, parents=True, exist_ok=True)
    with closing(sqlite3.connect(DB)) as db:
        db.execute("""CREATE TABLE IF NOT EXISTS applications (
            id INTEGER PRIMARY KEY, token TEXT UNIQUE NOT NULL, submitted TEXT NOT NULL,
            name TEXT NOT NULL, email TEXT NOT NULL, domain TEXT NOT NULL)""")
        existing = {r[1] for r in db.execute("PRAGMA table_info(applications)")}
        for column in ("enrollment", "year", "branch", "phone", "resume"):
            if column not in existing:
                db.execute(f"ALTER TABLE applications ADD COLUMN {column} TEXT NOT NULL DEFAULT ''")
        db.commit()
    sync_excel()
    threading.Thread(target=retry_export, daemon=True).start()


@app.get("/")
@app.get("/<path:filename>")
def site(filename="index.html"):
    return send_from_directory(ROOT / "site", filename)


def validate_application(data):
    keys = ("name", "email", "domain", "token", "enrollment", "year", "branch", "phone")
    if not isinstance(data, dict) or not all(isinstance(data.get(k), str) for k in keys):
        raise ValueError("Complete all fields.")
    name, email, domain, token, enrollment, year, branch, phone = (data[k].strip() for k in keys)
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9 ./_-]{0,39}", enrollment):
        raise ValueError("Enter the enrollment number from your college ID.")
    if year not in ("1st year", "2nd year", "3rd year", "4th year"):
        raise ValueError("Choose your current year of study.")
    if not branch.isprintable() or len(branch) > 100 or not any(c.isalpha() for c in branch):
        raise ValueError("Enter your branch or department.")
    if (
        len(phone) > 24
        or not re.fullmatch(r"\+?[0-9 ()-]+", phone)
        or not 7 <= sum(c.isdigit() for c in phone) <= 15
    ):
        raise ValueError("Enter a phone number with 7 to 15 digits.")
    if not (1 <= len(name) <= 70 and name.isprintable() and any(c.isalpha() for c in name)):
        raise ValueError("Enter your name using up to 70 characters.")
    if (
        len(email) > 254
        or not email.isprintable()
        or not re.fullmatch(r"[^@\s]+@[^@\s.]+(?:\.[^@\s.]+)+", email)
    ):
        raise ValueError("Enter a valid email address.")
    if domain not in DOMAINS or not re.fullmatch(r"[a-f0-9-]{36}", token):
        raise ValueError("Refresh the page and select a club domain.")
    return token, (name, email, domain, enrollment, year, branch, phone)


def read_resume(files):
    uploads = files.getlist("resume")
    if len(uploads) != 1 or not uploads[0].filename or files.keys() - {"resume"}:
        raise ValueError("Attach one PDF resume up to 5 MB.")
    upload = uploads[0]
    content = upload.read(MAX_PDF + 1)
    if len(content) > MAX_PDF:
        raise RequestEntityTooLarge()
    if not (
        upload.filename.lower().endswith(".pdf")
        and content.startswith(b"%PDF-")
        and b"%%EOF" in content[-1024:]
    ):
        raise ValueError("Please attach a valid PDF resume.")
    return content


def save_application(token, details, content):
    # Retries from one form must resolve to the same application and PDF.
    resume = hashlib.sha256(token.encode() + content).hexdigest() + ".pdf"
    fields = (*details, resume)
    created = None
    try:
        with closing(sqlite3.connect(DB)) as db, db:
            stamp = datetime.now(IST).replace(tzinfo=None).isoformat(timespec="seconds")
            db.execute(
                """INSERT INTO applications(token,submitted,name,email,domain,enrollment,year,branch,phone,resume)
                VALUES (?,?,?,?,?,?,?,?,?,?) ON CONFLICT(token) DO NOTHING""",
                (token, stamp, *fields),
            )
            row = db.execute(
                "SELECT id,name,email,domain,enrollment,year,branch,phone,resume FROM applications WHERE token=?",
                (token,),
            ).fetchone()
            if row[1:] != fields:
                raise Conflict(
                    "This application was already received. Reopen the form for a new application."
                )
            if not (RESUMES / resume).exists():
                with (RESUMES / resume).open("xb") as out:
                    created = RESUMES / resume
                    out.write(content)
                    out.flush()
                    os.fsync(out.fileno())
    except (sqlite3.Error, OSError):
        if created:
            created.unlink(missing_ok=True)
        raise
    return row[0]


@app.post("/api/applications")
def apply():
    request.max_content_length = MAX_FORM
    try:
        token, details = validate_application(request.form.to_dict())
        content = read_resume(request.files)
    except ValueError as error:
        return {"error": str(error)}, 400
    except RequestEntityTooLarge:
        return {"error": "Choose a PDF up to 5 MB."}, 413

    with lock:
        try:
            application_id = save_application(token, details, content)
        except Conflict as error:
            return {"error": error.description}, 409
        except (sqlite3.Error, OSError):
            return {"error": "Storage unavailable. Please try again shortly."}, 503
        sync_excel()
        return {"id": application_id, "saved": True, "excelPending": pending.is_set()}, 201


if __name__ == "__main__":
    initialize()
    club_events.setup(app)
    print(f"Website: {URL}\nExcel: {EXCEL}", flush=True)
    if "--open" in sys.argv:
        threading.Timer(1, webbrowser.open, args=(URL,)).start()
    serve(app, host="127.0.0.1", port=PORT, max_request_body_size=MAX_FORM)
