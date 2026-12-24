"""Run browser and persistence tests in an isolated data directory."""

import os
import subprocess
import sys
import tempfile
import time
import urllib.request
import uuid
from pathlib import Path

from openpyxl import load_workbook

with tempfile.TemporaryDirectory() as folder:
    os.environ.update(CLUB_DATA_DIR=folder, CLUB_PORT="18765")
    import server
    import settings

    process = subprocess.Popen([sys.executable, "server.py"])
    try:
        for _ in range(50):
            if process.poll() is not None:
                raise RuntimeError("Test server stopped")
            try:
                urllib.request.urlopen(settings.URL, timeout=1).close()
                break
            except OSError:
                time.sleep(0.2)
        subprocess.run(["node", "check.cjs"], check=True)
        subprocess.run(["node", "event-check.cjs"], check=True)
    finally:
        process.terminate()
        process.wait()

    def rows():
        return list(load_workbook(settings.EXCEL).active.values)

    assert len(rows()) == 7
    assert {r[3] for r in rows()[1:]} == {
        f"test{w}@example.com" for w in [1366, 390, 320, 810, 951, 1024]
    }
    assert [r[4] for r in rows()[1:]] == ["Technical", "Social Media", "Content Writer"] * 2
    assert rows()[0][4] == "Club domain"
    assert rows()[0][5:] == ("Enrollment number", "Year of study", "Branch", "Phone", "Resume")
    assert rows()[1][5:9] == ("00CS1366", "2nd year", "Computer Science", "+91 90000 00000")
    sheet = load_workbook(settings.EXCEL).active
    for idx in range(2, 8):
        pdf = settings.DATA / sheet.cell(idx, 10).hyperlink.target
        assert pdf.parent == settings.RESUMES and pdf.read_bytes().startswith(b"%PDF-")
    assert len(list(settings.RESUMES.glob("*.pdf"))) == 6
    import club_events

    club_events.setup(server.app, start_worker=False)
    client = server.app.test_client()
    from io import BytesIO

    def submit(payload, attach=True):
        if attach:
            payload = {**payload, "resume": (BytesIO(pdf.read_bytes()), "student.pdf")}
        return client.post(
            "/api/applications",
            data=payload,
            content_type="multipart/form-data",
            base_url=settings.URL,
            headers={"Origin": settings.URL},
        )

    data = {
        "token": str(uuid.uuid4()),
        "name": "=Test",
        "email": "safe@example.com",
        "domain": "Technical",
        "enrollment": "001234",
        "year": "1st year",
        "branch": "Civil",
        "phone": "9876543210",
    }
    for field, value in [
        ("branch", " "),
        ("year", "invalid"),
        ("year", "5th year"),
        ("year", "6th year"),
        ("enrollment", ""),
        ("phone", "abc"),
        ("phone", ""),
    ]:
        assert submit({**data, field: value}).status_code == 400
    assert submit(data, attach=False).status_code == 400
    assert submit({k: v for k, v in data.items() if k != "phone"}).status_code == 400
    for content, code in [(b"invalid", 400), (b"x" * (settings.MAX_PDF + 1), 413)]:
        response = client.post(
            "/api/applications",
            data={**data, "resume": (BytesIO(content), "fake.pdf")},
            base_url=settings.URL,
            headers={"Origin": settings.URL},
        )
        assert response.status_code == code
    assert client.get("/Resumes/" + pdf.name).status_code == 404
    assert submit(dict(data, email="bad")).status_code == 400
    assert submit(dict(data, domain="Unknown")).status_code == 400
    assert client.get("/Applications.xlsx").status_code == 404
    assert client.get("/applications.sqlite3").status_code == 404
    server.initialize()
    from unittest.mock import patch

    with patch("workbook.os.replace", side_effect=PermissionError("simulated Excel file lock")):
        server.app.logger.disabled = True
        result = submit(data)
        assert result.json["excelPending"] and result.json["saved"]
        assert len(rows()) == 7
    for _ in range(40):
        if not server.pending.is_set():
            break
        time.sleep(0.2)
    assert len(rows()) == 8 and rows()[-1][2] == "=Test"
    assert load_workbook(settings.EXCEL).active["C8"].data_type == "s"
    assert submit(data).json["id"] == result.json["id"] and len(rows()) == 8
    print(
        "Verified XLSX contents, restart, validation, private files, retry, literal text and simulated lock recovery."
    )

    client = server.app.test_client()

    def post(path, body):
        return client.post(
            "/api/" + path, json=body, base_url=settings.URL, headers={"Origin": settings.URL}
        )

    assert post("admin/events", {}).status_code == 401
    assert post("admin/login", {"key": "wrong"}).status_code == 401
    assert (
        post("admin/login", {"key": (Path(folder) / "Admin-Key.txt").read_text()}).status_code
        == 200
    )
    for email in ["second@example.com", "second@example.com", "unconfirmed@example.com"]:
        assert post("subscribe", {"email": email}).status_code == 200
    cfg = {
        "host": "invalid",
        "port": 465,
        "sender": "club@example.com",
        "user": "user",
        "password": "test",
        "url": "https://club.example.com",
    }
    messages = []

    def drain():
        with patch("club_events.smtplib.SMTP_SSL") as smtp:
            smtp.return_value.__enter__.return_value.send_message.side_effect = messages.append
            while club_events.process_one(cfg):
                pass

    drain()
    assert len(messages) == 3
    tokens = [m.get_content().split("#confirm=")[1].split()[0] for m in messages[:2]]
    for token in tokens:
        assert post("subscription", {"action": "confirm", "token": token}).status_code == 200
    event = {
        "title": "Cloud event",
        "category": "Workshop",
        "date": "2099-06-01",
        "time": "09:30",
        "duration": 90,
        "venue": "Campus",
        "description": "Intro",
    }
    assert post("admin/events", event).status_code == 200
    drain()
    assert len(messages) == 5
    assert {str(m["To"]) for m in messages[-2:]} == {
        "participant@example.com",
        "second@example.com",
    }
    assert all(
        "Campus" in m.get_content() and "09:30 AM IST" in m.get_content() for m in messages[-2:]
    )
    with club_events.database() as db:
        event["id"] = db.execute(
            "SELECT id FROM events WHERE title=?", (event["title"],)
        ).fetchone()[0]
    assert post("admin/events", event).status_code == 200
    drain()
    assert len(messages) == 5
    assert post("subscription", {"action": "unsubscribe", "token": tokens[0]}).status_code == 200
    event["venue"] = "Room 2"
    assert post("admin/events", event).status_code == 200
    drain()
    assert len(messages) == 6 and str(messages[-1]["To"]) == "second@example.com"
    print(
        "Verified separate SMTP messages with mock transport, confirmation, unchanged edits and unsubscribe."
    )
