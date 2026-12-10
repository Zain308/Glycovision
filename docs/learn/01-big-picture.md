# Lesson 01: The big picture

**Goal:** know the 4 parts of GlycoVision and follow one request from the phone to the database and back.

**Files to open:**
- [README.md](../../README.md)
- [glycovision-backend/main.py](../../glycovision-backend/main.py)
- [glycovision-backend/routers/bg.py](../../glycovision-backend/routers/bg.py)
- [glycovision-app/services/api.ts](../../glycovision-app/services/api.ts) (only the top 60 lines)

---

## 1. What the app does

GlycoVision is a diabetes helper app. A patient can:

1. take a photo of food and get the carbs,
2. get a research estimate of an insulin dose,
3. log blood sugar (BG = blood glucose, in mg/dL),
4. see a 60-minute forecast: will sugar go up (spike) or down (low)?
5. do a voice check for stress,
6. track steps, sleep, medicines, and make a report for the doctor.

## 2. The 4 parts

```
 Phone app  ──(HTTP + login token)──>  Backend API  ──>  Supabase database
 (glycovision-app)                     (glycovision-backend)
     │                                      │
     └──(sign in only)──> Supabase Auth     └──> ML model files
```

| Part | Folder | Built with | Job |
|---|---|---|---|
| Phone app | `glycovision-app/` | React Native + Expo (TypeScript) | Screens, camera, microphone, buttons |
| Backend | `glycovision-backend/` | Python + FastAPI | All logic and all APIs |
| Database + login | in the cloud | Supabase (a Postgres database + login service) | Stores users and their data |
| ML models | `glycovision-backend/models/` | PyTorch, scikit-learn | Recognise food, predict sugar |

**Key idea:** the app is mostly a "face". The backend is the "brain". Supabase is the "memory".

## 3. The backend folders

```
glycovision-backend/
  main.py        front door: creates the FastAPI app and plugs in all routers
  app.py         the same app, started on Hugging Face (lesson 11)
  core/          shared tools: settings, login check, database, rate limit
  routers/       the "doors": each file is a group of URLs
  services/      the "brains": the real logic
  models/        trained model files + schemas.py (shapes of requests/answers)
  ml/            scripts that TRAIN the models (run by you, not by the server)
  sql/           database changes you paste into Supabase
  scripts/       helper scripts (deploy, seed test data, email setup)
  tests/         automatic tests (pytest)
```

**Rule:** routers are thin. They read the request, check the login, call a service,
and return the answer. Services do the real work.

## 4. Follow one request: logging a blood sugar of 140

### Step 1: the user is signed in
The app signs in with Supabase directly (`glycovision-app/lib/supabase.ts`).
Supabase gives back a **JWT token**. Think of it as a signed ID card that says
"this is user 7f3a...". The app saves it on the phone.

### Step 2: the app sends the request
The app calls `logBg(140)` in `services/api.ts`. That sends:

```
POST http://<backend>/api/v1/log-bg
Authorization: Bearer <token>
{ "value": 140, "client_id": "a1b2-..." }
```

### Step 3: the backend front door
`main.py` builds the app and adds every router:

```python
app = FastAPI(title="GlycoVision AI Backend", ...)
app.add_middleware(RateLimitMiddleware)   # stops too many requests
app.add_middleware(CORSMiddleware, ...)   # browser rules
app.include_router(bg.router)             # ... and 9 more routers
```

FastAPI looks at the URL `/api/v1/log-bg` and finds the function for it.

### Step 4: the route function

```python
@router.post("/log-bg")
def log_bg(payload: BgLogRequest, user_id: str = Depends(get_current_user)):
    save_once("bg_readings", user_id, {"value": payload.value}, payload)
    return {"status": "logged", "value": payload.value}
```

Read it slowly. Three things happen:

1. **`payload: BgLogRequest`**: FastAPI turns the JSON body into a Python object and
   checks it. `BgLogRequest` (in `models/schemas.py`) says the value must be between
   20 and 600. A value of 5000 is refused with error **422** before your code runs.
2. **`Depends(get_current_user)`**: before the function runs, FastAPI runs
   `get_current_user` (in `core/auth.py`). It checks the token and gives back the
   user's ID. No token or a bad token means error **401**.
3. **`save_once(...)`**: writes one row into the `bg_readings` table, but never twice
   (lesson 02 explains why).

### Step 5: the answer goes back
The function returns a Python dict. FastAPI turns it into JSON:
`{"status": "logged", "value": 140}`. The app shows "Saved".

## 5. HTTP words you need

| Word | Meaning |
|---|---|
| GET | read something |
| POST | create something / run something |
| PUT | change something |
| DELETE | remove something |
| 200 | OK |
| 401 | not logged in / bad token |
| 404 | not found |
| 422 | the data you sent is wrong (FastAPI checks) |
| 429 | too many requests, wait |
| 500 | the server crashed |
| 503 | the server is not ready (try later) |

---

## Try it yourself
1. Start the backend with `start-backend.cmd`.
2. Open http://localhost:8000/health. You should see `{"status":"healthy"}`.
3. Open http://localhost:8000/docs and find `POST /api/v1/log-bg`.

## Check yourself
1. Which folder holds the logic, `routers/` or `services/`?
2. What does `Depends(get_current_user)` give the function?
3. Who checks that `value` is between 20 and 600?
4. Which error code do you get with no token?

Next: [Lesson 02: Backend core](02-backend-core.md)
