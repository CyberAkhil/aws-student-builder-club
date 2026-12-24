"""Local paths and shared club settings."""

import os
from datetime import timedelta, timezone
from pathlib import Path

DEFAULT_DATA = Path(os.getenv("LOCALAPPDATA") or Path.home()) / "SATI-Cloud-Club"
DATA = Path(os.getenv("CLUB_DATA_DIR", DEFAULT_DATA))
DB = DATA / "applications.sqlite3"
RESUMES = DATA / "Resumes"
MAX_PDF = 5 * 1024 * 1024
MAX_FORM = MAX_PDF + 65536
EXCEL = DATA / "Applications.xlsx"
PORT = int(os.getenv("CLUB_PORT", "8765"))
URL = f"http://127.0.0.1:{PORT}"
DOMAINS = ("Technical", "Social Media", "Content Writer")
IST = timezone(timedelta(hours=5, minutes=30))
