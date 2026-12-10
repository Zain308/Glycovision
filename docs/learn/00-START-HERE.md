# Learn GlycoVision: start here

These lessons explain the whole GlycoVision project, one small step at a time.
Read them **in order**. Each lesson uses what the earlier ones taught.

Each lesson has the same parts:

- **Goal**: what you will understand at the end
- **Files to open**: open them next to the lesson and follow along
- **Explanation**: with small pieces of the real code
- **Try it yourself**: a small thing to do so it sticks
- **Check yourself**: questions. If you can answer them, go to the next lesson.

## The lessons

| # | Lesson | What you learn |
|---|---|---|
| 01 | [The big picture](01-big-picture.md) | The 4 parts and how one request travels |
| 02 | [Backend core](02-backend-core.md) | config, login check (JWT), database client, rate limit |
| 03 | [The database](03-database.md) | Every table, what it holds, and the safety rules |
| 04 | [Simple APIs](04-simple-apis.md) | profile, blood sugar, dashboard, timeline, delete |
| 05 | [Meal photo to carbs](05-meal-photo.md) | Upload, background job, food model, nutrition table |
| 06 | [Insulin math](06-insulin-math.md) | Bolus formula, insulin on board, dose test |
| 07 | [Spike prediction and forecast (ML)](07-spike-ml.md) | Dataset, labels, Random Forest, forecast model |
| 08 | [Voice and stress](08-voice-stress.md) | Voice features, personal baseline, stress gauge |
| 09 | [Health, fitness, care plan](09-health-fitness-care.md) | Health Connect sync, fitness, medicines, care plan |
| 10 | [The phone app](10-the-app.md) | Screens, login, API client, offline mode |
| 11 | [Tests and deployment](11-tests-deploy.md) | Running tests, Hugging Face, EAS APK |

## The API map (keep this open)

Every backend URL starts with `/api/v1` (except `/`, `/health`, `/auth/confirmed`).
All of them need a login token except those three.

| Router file | Endpoints | Lesson |
|---|---|---|
| `routers/profile.py` | `GET /profile`, `PUT /profile` | 04 |
| `routers/bg.py` | `POST /log-bg`, `GET /bg-readings`, `GET /bg-history` | 04 |
| `routers/dashboard.py` | `GET /dashboard-summary`, `GET /timeline-today`, `DELETE /entries/{kind}/{id}` | 04 |
| `routers/meal.py` | `POST /analyze-meal-async`, `GET /analysis-status/{job_id}`, `GET /dish-nutrition/{name}`, `GET /foods`, `POST /log-meal` | 05 |
| `routers/bolus.py` | `POST /calculate-intervention`, `GET /current-iob`, `POST /log-bolus` | 06 |
| `routers/spike.py` | `GET /patient-snapshot`, `POST /generate-training-samples`, `GET /spike-model-info`, `POST /predict-spike`, `GET /app-spike-model-info`, `GET /spike-risk`, `GET /spike-intervention` | 07 |
| `routers/stress.py` | `POST /stress-analyze`, `GET /voice-history`, `GET /voice-baseline`, `GET /voice-baseline/saved`, `GET /stress-context`, `GET /stress-pattern` | 08 |
| `routers/health.py` | `POST /health-sync`, `POST /log-activity`, `GET /activity-today`, `GET /body-metrics`, `GET /stress-gauge`, `GET /care-plan` | 09 |
| `routers/fitness.py` | `GET /fitness`, `POST /vitals`, `DELETE /vitals/{id}`, `DELETE /activity/{id}` | 09 |
| `routers/care.py` | `GET/POST /medicines`, `PUT/DELETE /medicines/{id}`, `POST /medicines/{id}/log`, `GET /report`, `GET /export`, `POST /delete-account` | 09 |

**Best tool while learning:** start the backend (`start-backend.cmd`) and open
http://localhost:8000/docs. FastAPI makes this page by itself from the code. You can
press "Authorize", paste a login token, and call every API by hand.
