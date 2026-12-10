# Testing guide

## Run the tests

```powershell
# Server (about 1,500 tests)
cd glycovision-backend
.\venv\Scripts\python.exe -m pytest tests -q

# App (about 240 tests)
cd glycovision-app
npx tsc --noEmit
npm test
```

Run only the `tests` folder: `glycovision-backend/ml/` holds training scripts whose names start with `test_` and need the original training models.

## What needs what

| Tests | Need |
|---|---|
| Most server tests | Nothing: the database is replaced by a fake in `tests/conftest.py` |
| `test_patient_matrix.py`, parts of `test_care_plan.py` | `models/forecast/forecast.joblib` |
| `test_food_model.py`, dish lookup in `test_jobs_and_api.py` | `models/pakistani_food_model.pth` |
| `test_food_model.py` photo checks | The local photo set in `E:\Glycovision\kaggle-upload` |

Tests whose files are missing are **skipped**, not failed. Get the models with the [setup guide](setup.md#model-files).

## Continuous integration

`.github/workflows/ci.yml` runs on every push to `main` and every pull request:

| Job | Steps |
|---|---|
| Backend tests | Python 3.14, CPU PyTorch, requirements, downloads the deployed forecast and food models (checked by SHA-256), `pytest tests` |
| App | Node 24, `npm ci`, `tsc --noEmit`, `jest --ci` |

The model checksums in the workflow are the ones deployed on the Hugging Face Space. After retraining a model, update `FORECAST_SHA256` or `FOOD_SHA256`.

## Where tests live

| Area | Server | App |
|---|---|---|
| Dose and insulin on board | `test_bolus_engine.py`, `test_iob_engine.py` | — |
| Forecast and care plan | `test_care_plan.py`, `test_patient_matrix.py` | `glucose.test.ts`, `care-plan.test.ts` |
| Food | `test_vision_pipeline.py`, `test_food_model.py`, `test_nutrition.py` | `portion-and-limits.test.ts` |
| Offline | `test_offline.py` | `offline.test.ts` |
| Fitness and health | `test_fitness.py` | `fitness.test.ts` |
| Medicines, report, account | `test_care.py` | `care.test.ts`, `notifications-and-inbox.test.ts` |
| API, auth, limits | `test_jobs_and_api.py`, `test_rate_limit.py` | `api.test.ts`, `errors.test.ts`, `auth-body.test.ts` |

## Writing a test

- Test behaviour a user would notice: "a dose is lowered when the curve drops below 80", not internal details.
- Anything touching doses, forecasts or safety limits needs a test at the exact limit and one on each side.
- Never use real patient data. Use made-up numbers and the fake user in `conftest.py`.
