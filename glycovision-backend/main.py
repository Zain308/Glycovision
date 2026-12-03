from fastapi import FastAPI
from fastapi.responses import HTMLResponse
from fastapi.middleware.cors import CORSMiddleware
from routers import (
    meal,
    bolus,
    stress,
    dashboard,
    profile,
    bg,
    spike,
    care,
    fitness,
    health,
)
from core.config import get_settings
from core.rate_limit import RateLimitMiddleware


settings = get_settings()

app = FastAPI(
    title="GlycoVision AI Backend",
    description="Medical Digital Twin for Type 1 Diabetes – Computer Vision + Bolus Engine + Stress Biomarkers",
    version="1.0.0",
    docs_url="/docs",
)

# Per-caller request limits (429 when exceeded); see core/rate_limit.py.
app.add_middleware(RateLimitMiddleware)

app.add_middleware(
    CORSMiddleware,
    # Set CORS_ORIGINS in .env to restrict browser access in production.
    allow_origins=settings.cors_origin_list,
    # Auth uses a bearer token, not cookies, so credentials aren't needed.
    # (Browsers also reject credentials combined with a "*" origin.)
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(meal.router)
app.include_router(bolus.router)
app.include_router(stress.router)
app.include_router(dashboard.router)
app.include_router(profile.router)
app.include_router(bg.router)
app.include_router(
    spike.router
)
app.include_router(health.router)
app.include_router(fitness.router)
app.include_router(care.router)


@app.get("/")
def root():
    return {
        "service": "GlycoVision AI",
        "status": "online",
        "version": "1.0.0",
        "modules": ["vision", "bolus", "stress"]
    }

@app.get("/health")
def health():
    return {"status": "healthy"}


# Where the sign-up email's "Confirm" button lands. Supabase verifies the
# address first, then opens this page: it must be the project's Site URL and
# listed under Redirect URLs (Supabase -> Authentication -> URL Configuration).
CONFIRMED_PAGE = """<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Email confirmed - GlycoVision</title>
<style>
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;
font-family:-apple-system,Roboto,"Segoe UI",Arial,sans-serif;background:#EEF5FF;color:#0D1A2E}
.card{background:#fff;border-radius:24px;padding:32px 24px;max-width:360px;margin:16px;text-align:center;
box-shadow:0 8px 30px rgba(22,87,190,.12)}
.mark{width:64px;height:64px;border-radius:50%;background:#E3F7EF;color:#12A06E;font-size:36px;
line-height:64px;margin:0 auto 16px}
h1{font-size:22px;margin:0 0 8px}p{font-size:16px;line-height:1.5;color:#4E5C72;margin:0}
</style></head><body><main class="card"><div class="mark">&#10003;</div>
<h1>Your email is confirmed</h1>
<p>Go back to the GlycoVision app and sign in with your email and password.</p>
</main></body></html>"""


@app.get("/auth/confirmed", response_class=HTMLResponse, include_in_schema=False)
def email_confirmed():
    return CONFIRMED_PAGE
