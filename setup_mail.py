"""Provision sender settings on this computer, outside the project folder."""

import json
from getpass import getpass
from urllib.parse import urlsplit

from settings import DATA

folder = DATA
folder.mkdir(parents=True, exist_ok=True, mode=0o700)
print("Saving enables automatic delivery of pending confirmation and event emails.")
print("Use a dedicated SMTP account. The credential is saved locally in", folder)
host = input("SMTP host: ").strip()
port = int(input("Port (465 for TLS or 587 for STARTTLS): "))
user = input("SMTP username: ").strip()
sender = input("From email address: ").strip()
url = input("Public HTTPS website URL (used in subscription links): ").strip().rstrip("/")
if not (
    host
    and port in (465, 587)
    and user
    and "@" in sender
    and urlsplit(url).scheme == "https"
    and urlsplit(url).hostname
):
    raise SystemExit("Check the host, port, username, email and HTTPS URL.")
password = getpass("SMTP app password (hidden): ")
if not password or input("Type ENABLE to start mail delivery: ") != "ENABLE":
    raise SystemExit("Settings unchanged.")
path = folder / "smtp.json"
tmp = path.with_suffix(".tmp")
tmp.write_text(
    json.dumps(
        {
            "host": host,
            "port": port,
            "user": user,
            "password": password,
            "sender": sender,
            "url": url,
        }
    ),
    encoding="utf8",
)
tmp.chmod(0o600)
tmp.replace(path)
print("Sender configured. Check the delivery counts on the admin page.")
