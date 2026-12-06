"""
Set up GlycoVision's sign-in emails in Supabase, in one go.

Without this, Supabase sends its default emails: a "Confirm email address"
LINK (no code) that opens http://localhost:3000. This script switches the
sign-up and password-reset emails to a 6-digit code, points every leftover
link at the server's "Your email is confirmed" page, and, if you give one,
sends email through your own Gmail so codes are not held back by Supabase's
built-in limit of a few emails an hour.

It uses the Supabase Management API with a personal access token:
  1. Open https://supabase.com/dashboard/account/tokens
  2. "Generate new token", name it "glycovision-setup", copy it.
  3. Run (from glycovision-backend):
       .\\venv\\Scripts\\python.exe scripts\\setup_auth_emails.py
     and paste the token when asked. It is not shown, saved or logged.
     Delete the token on the same page afterwards if you like.

Optional Gmail sending: the script asks for a Gmail address and a Google
"app password" (Google Account -> Security -> 2-Step Verification ->
App passwords). Press Enter to skip.
"""

import getpass
import json
import smtplib
import ssl
import sys
from email.message import EmailMessage
from pathlib import Path
from urllib.parse import urlparse

import requests

ROOT = Path(__file__).resolve().parents[1]
API = "https://api.supabase.com/v1/projects/{ref}/config/auth"
SERVER = "https://zyynn-glycovision-api.hf.space"
CONFIRMED_PAGE = f"{SERVER}/auth/confirmed"
APP_LINK = "glycovisionapp://**"

STYLE = "font-family:Arial,sans-serif;color:#0f172a"
CODE_STYLE = "font-size:34px;font-weight:bold;letter-spacing:8px;color:#1d4ed8;margin:18px 0"


def code_email(title: str, line: str) -> str:
    return (
        f'<div style="{STYLE}">'
        f"<h2>{title}</h2>"
        f"<p>{line}</p>"
        f'<p style="{CODE_STYLE}">{{{{ .Token }}}}</p>'
        "<p>The code works for 1 hour. Never share it with anyone.</p>"
        "<p>If you did not ask for this, you can ignore this email.</p>"
        "<p>GlycoVision</p>"
        "</div>"
    )


TEMPLATES = {
    "mailer_subjects_confirmation": "Your GlycoVision code: {{ .Token }}",
    "mailer_templates_confirmation_content": code_email(
        "Confirm your email", "Enter this code in the GlycoVision app to finish creating your account:"
    ),
    "mailer_subjects_recovery": "Reset your GlycoVision password: {{ .Token }}",
    "mailer_templates_recovery_content": code_email(
        "Reset your password", "Enter this code in the GlycoVision app to choose a new password:"
    ),
    "mailer_subjects_magic_link": "Your GlycoVision sign-in code: {{ .Token }}",
    "mailer_templates_magic_link_content": code_email(
        "Your sign-in code", "Enter this code in the GlycoVision app to sign in:"
    ),
    "mailer_otp_length": 6,
    "mailer_otp_exp": 3600,
    "mailer_autoconfirm": False,
}


def project_ref() -> str:
    env = ROOT / ".env"
    for line in env.read_text(encoding="utf-8").splitlines() if env.exists() else []:
        if line.strip().startswith("SUPABASE_URL="):
            host = urlparse(line.split("=", 1)[1].strip().strip('"')).hostname or ""
            if host.endswith(".supabase.co"):
                return host.split(".")[0]
    ref = input("Supabase project ref (the part before .supabase.co): ").strip()
    if not ref:
        sys.exit("No project ref given.")
    return ref


def allow_list(current: str | None) -> str:
    items = [u.strip() for u in (current or "").split(",") if u.strip()]
    for url in (CONFIRMED_PAGE, APP_LINK):
        if url not in items:
            items.append(url)
    return ",".join(items)


def gmail_works(address: str, app_password: str) -> str | None:
    """Logs in to Gmail and sends one test email to the same address.
    Returns None when it worked, or what went wrong in plain words."""
    msg = EmailMessage()
    msg["Subject"] = "GlycoVision: email sending works"
    msg["From"] = f"GlycoVision <{address}>"
    msg["To"] = address
    msg.set_content("This test email means GlycoVision can send sign-up and password codes from this Gmail.")
    try:
        with smtplib.SMTP_SSL("smtp.gmail.com", 465, context=ssl.create_default_context(), timeout=30) as smtp:
            smtp.login(address, app_password)
            smtp.send_message(msg)
    except (smtplib.SMTPAuthenticationError, smtplib.SMTPServerDisconnected):
        # Gmail answers a wrong login with 535, or by closing the connection.
        return ("Gmail refused the login. Use a Google APP PASSWORD (16 letters), not your normal password: "
                "Google Account -> Security -> 2-Step Verification (turn on) -> App passwords.")
    except (OSError, smtplib.SMTPException) as error:
        return f"Could not reach Gmail: {error}"
    return None


def choose_sender(current: dict) -> dict:
    """The sender part of the change: Gmail (tested first), Supabase's own, or unchanged."""
    host = current.get("smtp_host")
    sender = f"{host} as {current.get('smtp_user')}" if host else "Supabase (built-in, a few emails an hour)"
    print(f"\nEmails are sent by: {sender}")
    print("  1  Send through my Gmail (tested before saving)")
    print("  2  Send through Supabase's built-in sender")
    print("  3  Leave it as it is")
    pick = input("Choose 1, 2 or 3: ").strip()
    if pick == "1":
        gmail = input("Gmail address: ").strip()
        app_password = getpass.getpass("Google app password (hidden, 16 letters): ").replace(" ", "")
        problem = gmail_works(gmail, app_password)
        if problem:
            sys.exit(f"\nNothing was changed. {problem}")
        print(f"Gmail works: a test email was sent to {gmail}.")
        return dict(
            smtp_host="smtp.gmail.com", smtp_port="465", smtp_user=gmail, smtp_pass=app_password,
            smtp_admin_email=gmail, smtp_sender_name="GlycoVision", rate_limit_email_sent=100,
        )
    if pick == "2":
        return {"smtp_host": None, "smtp_port": None, "smtp_user": None, "smtp_pass": None,
                "smtp_admin_email": None, "smtp_sender_name": None}
    return {}


def main() -> None:
    ref = project_ref()
    print(f"Project: {ref}")
    token = getpass.getpass("Paste your Supabase personal access token (hidden): ").strip()
    if not token:
        sys.exit("No token given.")
    headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
    url = API.format(ref=ref)

    r = requests.get(url, headers=headers, timeout=30)
    if r.status_code in (401, 403):
        sys.exit("Supabase refused the token. Make a new one at https://supabase.com/dashboard/account/tokens")
    r.raise_for_status()
    current = r.json()

    change = dict(TEMPLATES)
    change["site_url"] = CONFIRMED_PAGE
    change["uri_allow_list"] = allow_list(current.get("uri_allow_list"))

    change.update(choose_sender(current))

    r = requests.patch(url, headers=headers, data=json.dumps(change), timeout=30)
    if not r.ok:
        sys.exit(f"Supabase did not accept the settings ({r.status_code}): {r.text[:300]}")

    after = requests.get(url, headers=headers, timeout=30).json()
    checks = {
        "Sign-up email sends a code": "{{ .Token }}" in (after.get("mailer_templates_confirmation_content") or ""),
        "Password-reset email sends a code": "{{ .Token }}" in (after.get("mailer_templates_recovery_content") or ""),
        "Leftover links open the GlycoVision page, not localhost": after.get("site_url") == CONFIRMED_PAGE,
        "App and page are allowed as redirects": CONFIRMED_PAGE in (after.get("uri_allow_list") or ""),
        "Email confirmation is on": after.get("mailer_autoconfirm") is False,
        "Codes are 6 digits": after.get("mailer_otp_length") == 6,
    }
    if change.get("smtp_host"):
        checks["Emails go out through your Gmail"] = after.get("smtp_host") == "smtp.gmail.com"
    elif "smtp_host" in change:
        checks["Emails go out through Supabase's own sender"] = not after.get("smtp_host")
    print()
    for name, ok in checks.items():
        print(f"  {'OK  ' if ok else 'FAIL'}  {name}")
    if not after.get("smtp_host"):
        print("\n  Note: Supabase's built-in sender allows only a few emails an hour.")
        print("  Run this again with a Gmail app password when testers sign up often.")

    page = requests.get(CONFIRMED_PAGE, timeout=60).status_code
    print(f"\n  The 'Your email is confirmed' page on the server: {'OK' if page == 200 else 'missing (upload the server)'}")
    sys.exit(0 if all(checks.values()) else 1)


if __name__ == "__main__":
    main()
