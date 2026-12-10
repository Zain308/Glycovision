# Security policy

GlycoVision handles health data, so security reports are taken seriously.

## Reporting a vulnerability

**Please do not open a public issue for a security problem.**

Report it privately through GitHub: open the repository's **Security** tab → **Report a vulnerability**. Include:

- what the problem is and where (file, endpoint or screen),
- steps to reproduce it,
- what an attacker could do with it.

You will get a reply within 7 days. Once a fix is released you will be credited, unless you prefer not to be.

## Supported versions

Only the latest release of the app and the current `main` branch of the server get security fixes.

| Version | Supported |
|---|---|
| App 1.3.x / server `main` | ✅ |
| Older | ❌ |

## Scope

In scope: the FastAPI server, the Expo app, the database migrations in `glycovision-backend/sql/`, and the sign-in flow.

Out of scope: Supabase, Hugging Face and Expo themselves (report those to the vendor), and attacks that need a rooted phone or physical access to an unlocked device.

## How secrets are handled

- Keys live in `.env` files and in the hosting dashboards, never in git. `.env.example` files list the names only.
- The Supabase **service-role** key is used only by the server. The app only ever holds the public anon key.
- Every API request is checked against Supabase's public signing keys (JWKS), and every database query is filtered by the signed-in user.

If you find a secret committed anywhere in the history, report it as a vulnerability.
