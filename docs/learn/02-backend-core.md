# Lesson 02: Backend core

**Goal:** understand the 5 small tools every API uses: settings, login check,
database client, rate limit and "save once".

**Files to open:**
- [core/config.py](../../glycovision-backend/core/config.py)
- [core/auth.py](../../glycovision-backend/core/auth.py)
- [core/db.py](../../glycovision-backend/core/db.py)
- [core/rate_limit.py](../../glycovision-backend/core/rate_limit.py)
- [core/user_time.py](../../glycovision-backend/core/user_time.py)
- [services/entries.py](../../glycovision-backend/services/entries.py)
- [models/schemas.py](../../glycovision-backend/models/schemas.py) (just skim it)

---

## 1. Settings: `core/config.py`

Secrets (like database keys) must never be written in the code. They live in a
file called `.env`, which is never put in git. `.env.example` shows every setting.

```python
class Settings(BaseSettings):
    supabase_url: str = ""
    supabase_service_role_key: str = ""
    calorieninjas_api_key: str = ""
    use_ollama_fallback: bool = True
    default_timezone: str = "Asia/Karachi"
    ...
    model_config = SettingsConfigDict(env_file=BACKEND_ROOT / ".env")

@lru_cache()
def get_settings():
    return Settings()
```

- `BaseSettings` (from pydantic) reads each field from the environment or `.env`.
  `supabase_url` is read from `SUPABASE_URL` (the name in capitals).
- `@lru_cache()` means: make the settings **once**, then reuse the same object.

## 2. Login check: `core/auth.py`

**What is a JWT?** A text like `xxxxx.yyyyy.zzzzz`. The middle part holds data
(`sub` = user ID, `exp` = expiry time). The last part is a **signature** made with
Supabase's private key. Anyone can read a JWT, but nobody can change it without
breaking the signature.

`get_current_user` does this:

1. No `Authorization` header? → **401** "Missing Authorization header".
2. Not `Bearer ...`? → **401**.
3. Download Supabase's **public** keys from
   `<SUPABASE_URL>/auth/v1/.well-known/jwks.json` (`PyJWKClient` caches them).
4. `jwt.decode(...)` checks the signature, the expiry and `audience="authenticated"`.
   `leeway=30` allows 30 seconds of clock difference.
5. Errors become clear messages:
   - expired → 401 "Token expired, please log in again"
   - unknown key → 401 "Invalid token"
   - Supabase keys page not reachable → **503** (not the user's fault)
6. Return `payload["sub"]`, the user's ID (a UUID).

Every protected route uses it the same way:

```python
def some_route(user_id: str = Depends(get_current_user)):
```

**Important:** the backend never trusts a user ID sent in the body. It only trusts
the ID inside the signed token. That is why one user cannot read another user's data.

## 3. Database client: `core/db.py`

```python
def get_db() -> Client:
    return create_client(settings.supabase_url, settings.supabase_service_role_key)
```

- It makes a new Supabase client each time (safer with many threads).
- It uses the **service-role key**. This key ignores all database security rules.
  So the backend must always add `.eq("user_id", user_id)` to its queries.
  Look for that in every service you read.

How a query looks (Supabase Python library):

```python
db.table("bg_readings")          # FROM bg_readings
  .select("id, value, logged_at") # SELECT these columns
  .eq("user_id", user_id)         # WHERE user_id = ...
  .gte("logged_at", today_start)  # AND logged_at >= ...
  .order("logged_at", desc=True)  # ORDER BY logged_at DESC
  .execute()                      # run it; the rows are in .data
```

Insert / update / delete:

```python
db.table("meals").insert({...}).execute()
db.table("profiles").update({...}).eq("id", user_id).execute()
db.table("vitals").delete().eq("id", 5).eq("user_id", user_id).execute()
```

## 4. Rate limit: `core/rate_limit.py`

A **middleware** is code that runs on **every** request before the route.
This one stops a user from sending too many requests.

- "heavy" requests (photo analysis, voice analysis): **20 per minute**
- everything else: **120 per minute**
- `/`, `/health`, `/docs` are free.
- A caller is identified by a hash of their token (or IP if no token).
- It keeps a list of request times for the last 60 seconds (a "sliding window").
  Too many → **429** with a `Retry-After` header.

The counters live in memory, so they reset when the server restarts. That is fine
for one server.

## 5. The user's time: `core/user_time.py`

"Today" for a patient in Pakistan starts at midnight in Pakistan, not at midnight UTC.

- `get_profile_row(db, user_id)`: read the user's profile (or `None`).
- `user_timezone(profile)`: the profile's timezone, else `DEFAULT_TIMEZONE`, else UTC.
- `local_day_start_utc_iso(tz)`: "midnight today in the user's zone", written in UTC
  so it can be compared with `logged_at` in the database.

## 6. Save once: `services/entries.py`

**The problem:** the phone sends a meal. The server saves it, but the answer is lost
(bad internet). The phone thinks it failed and sends it again. Now the meal is saved
twice, and the insulin math (lesson 06) would be wrong.

**The fix:** the phone gives every entry an ID called `client_id`. The server:

```python
def save_once(table, user_id, row, payload) -> bool:
    if already_saved(table, user_id, payload):   # same client_id already stored?
        return False                             # yes: do nothing
    row = {"user_id": user_id, **row}
    if payload.age_seconds is not None:
        row["logged_at"] = made_at(payload).isoformat()   # keep the real time
    if payload.client_id is not None:
        row["client_id"] = str(payload.client_id)
    get_db().table(table).insert(row).execute()
    return True
```

- `age_seconds` = "this entry was made N seconds ago". The server uses it to store
  the time the user really made the entry (it may have waited offline for hours).
  It uses an age, not the phone's clock time, so a phone with a wrong clock still works.
- The database also has a unique index on `(user_id, client_id)` (lesson 03).
  If two copies arrive at the exact same moment, the database refuses the second one
  (error code `23505`) and `save_once` treats that as "already saved".

## 7. Schemas: `models/schemas.py`

Pydantic classes describe what a request must look like. Examples:

```python
class Entry(BaseModel):
    client_id: Optional[UUID] = None
    age_seconds: Optional[float] = Field(default=None, ge=0, le=30*24*3600)

class BgLogRequest(Entry):          # BgLogRequest has client_id + age_seconds + value
    value: float = Field(..., gt=20, lt=600)
```

- `...` means "required".
- `gt` = greater than, `ge` = greater or equal, `lt`/`le` = less than (or equal).
- Wrong data → FastAPI answers **422** by itself.

---

## Try it yourself
1. Open `.env.example` in `glycovision-backend` and read every setting.
2. In `/docs`, call `GET /api/v1/profile` **without** pressing Authorize. You get 401.
3. Search the `services/` folder for `.eq("user_id"` and count how often it appears.

## Check yourself
1. Why does the backend use `.eq("user_id", user_id)` on every query?
2. What is inside the middle part of a JWT?
3. What happens when the same `client_id` arrives twice?
4. How many photo analyses can one user start per minute?

Next: [Lesson 03: The database](03-database.md)
