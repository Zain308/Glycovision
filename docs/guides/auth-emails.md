# Sign-in email guide

GlycoVision signs people in with **email and password**, and confirms new accounts and password resets with a **6-digit code** typed into the app. A new Supabase project does something else: it emails a confirmation **link** that opens `http://localhost:3000`. One script fixes that.

## What the script changes

`glycovision-backend/scripts/setup_auth_emails.py` uses the Supabase Management API to:

| Setting | New value |
|---|---|
| Sign-up email | A 6-digit code, valid 1 hour |
| Password-reset email | A 6-digit code, valid 1 hour |
| Site URL | `https://zyynn-glycovision-api.hf.space/auth/confirmed` (a "Your email is confirmed" page), so a leftover link never opens localhost |
| Redirect allow list | That page and `glycovisionapp://**` |
| Email confirmation | On |
| Sender (optional) | Your Gmail, tested before saving |

Then it reads the settings back and prints **OK** or **FAIL** for each one.

## Run it

1. Make a personal access token: https://supabase.com/dashboard/account/tokens → **Generate new token**.
2. From `glycovision-backend`:

   ```powershell
   .\venv\Scripts\python.exe scripts\setup_auth_emails.py
   ```

3. Paste the token when asked. It is hidden, not saved and not logged. Delete it on the same page afterwards.
4. Choose who sends the emails:
   - **1, Gmail (recommended):** Supabase's built-in sender allows only a few emails an hour, so testers soon stop getting codes. Use a Google **app password**: Google Account → Security → 2-Step Verification → App passwords. Your normal Gmail password will not work. The script sends a test email before it saves anything.
   - **2, Supabase's own sender:** fine for a quick test.
   - **3, leave it as it is.**

The project ref is read from `SUPABASE_URL` in `.env`.

## How the app uses the codes

| Flow | App calls |
|---|---|
| Sign up | `signUp` → code email → `verifyOtp({ type: "signup" })` |
| Resend | `resend({ type: "signup" })`, allowed after 60 s |
| Forgot password | `resetPasswordForEmail` → code email → `verifyOtp({ type: "recovery" })` → `updateUser({ password })` → sign out → login screen |
| Duplicate sign-up | Supabase returns a user with no identities → "This email already has an account" |

The server never sees passwords. It only checks each request's login token against Supabase's public keys (JWKS).

## Troubleshooting

| Message | Cause and fix |
|---|---|
| "Error sending confirmation email" | The Gmail login in Supabase is wrong (often a normal password instead of an app password). Run the script again and choose 1 |
| "Too many emails were sent" | The built-in sender's hourly limit. Switch to Gmail |
| "Gmail refused the login" (from the script) | Use an app password; 2-Step Verification must be on first |
| Emails go to spam | Mark one as "Not spam"; for a real launch, use a domain with SPF and DKIM |
| A confirmation link opens localhost | The script hasn't been run on this project |
