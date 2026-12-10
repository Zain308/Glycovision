# Lesson 11: Tests and deployment

**Goal:** run the tests, and understand how the backend runs on Hugging Face and the
app becomes an APK.

**Files to open:**
- [glycovision-backend/tests/](../../glycovision-backend/tests/) (start with `conftest.py`)
- [glycovision-app/__tests__/](../../glycovision-app/__tests__/)
- [glycovision-backend/app.py](../../glycovision-backend/app.py)
- [glycovision-backend/Dockerfile](../../glycovision-backend/Dockerfile)
- [glycovision-app/eas.json](../../glycovision-app/eas.json)
- [start-backend.ps1](../../start-backend.ps1), [start-app.ps1](../../start-app.ps1)

---

## 1. Running locally

| What | How |
|---|---|
| Backend | `start-backend.cmd` → runs `uvicorn main:app` on port 8000 |
| App | `start-app.cmd` → updates the backend IP in `glycovision-app/.env`, starts Expo with a clean cache |
| Phone | Expo Go (SDK 58), same Wi-Fi as the PC |

## 2. Backend tests (pytest)

```powershell
cd E:\Glycovision\glycovision-backend
.\venv\Scripts\python.exe -m pytest -q
```

| Test file | Tests |
|---|---|
| `test_bolus_engine.py`, `test_iob_engine.py` | the formula and the insulin curve (lesson 06) |
| `test_care.py`, `test_care_plan.py`, `test_patient_matrix.py` | care plan for many kinds of patient |
| `test_vision_pipeline.py`, `test_food_model.py`, `test_nutrition.py` | food recognition and nutrition (lesson 05) |
| `test_offline.py` | `save_once`, `client_id`, `age_seconds` (lesson 02) |
| `test_rate_limit.py`, `test_jobs_and_api.py` | rate limit, jobs, API answers |
| `test_fitness.py`, `test_stress_pattern.py` | lessons 08 and 09 |

**Tip:** tests are the best way to learn a function. Each test is
"input → expected output" written by the author.

## 3. App tests (Jest)

```powershell
cd E:\Glycovision\glycovision-app
npx jest
```
Files in `__tests__/` test the API client, offline outbox, charts, fitness and care.

## 4. Backend on Hugging Face Spaces (free)

- Space: `zyynn/glycovision-api`, URL `https://zyynn-glycovision-api.hf.space`.
- It uses the **Gradio SDK on ZeroGPU** (free). `app.py` is the entry point: it starts
  the **same** FastAPI app from `main.py`, and adds a small Gradio status page at `/ui`.
- Important details inside `app.py`:
  - `import spaces` must come **before** torch, or ZeroGPU refuses to start
  - `GLYCOVISION_DEVICE=cpu`: on ZeroGPU a GPU only exists inside special functions
  - `GRADIO_SSR_MODE=false`: otherwise Gradio starts a Node server that takes the port
  - `USE_OLLAMA_FALLBACK=false`: no Ollama on the server
- Secrets (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`) are set in the Space settings,
  never in the code.
- The build folder is made by `scripts/build_hf_space.py`. Spike models are
  compressed (`scripts/compress_models.py`) because a Space has a 1 GB limit.
- A free Space **sleeps** when idle. Open `/health` a minute before a demo.

The `Dockerfile` is another way to run it (a Docker Space or any server): Python,
ffmpeg, CPU-only PyTorch, `uvicorn main:app --port 7860`.

## 5. App as an APK (EAS Build)

`eas.json` has two profiles:
- `preview` → an **APK** you can install directly (used for testing and demos)
- `production` → an **app bundle** for the Play Store

`EXPO_PUBLIC_*` values for builds are stored on EAS, not taken from your local `.env`.
`eas-cli` is kept in `E:\Glycovision\tools\eas` (not inside the app). Build with
`EAS_NO_VCS=1` and `EAS_PROJECT_ROOT=E:/Glycovision/glycovision-app`, otherwise it
uploads the whole 1 GB repo.

The app version is in `app.json` (`version` and `android.versionCode`). Raise both
for each new APK.

## 6. The whole system, one last time

```
Phone (Expo app)
 ├─ signs in with Supabase Auth → JWT
 ├─ services/api.ts → HTTPS + Bearer JWT → Hugging Face Space
 │     main.py → rate limit → router → get_current_user (checks JWT)
 │              → services (logic + ML models loaded once)
 │              → Supabase Postgres (service-role key, always filtered by user_id)
 └─ lib/offline.ts keeps entries on the phone until the server has them (once only)

ML training (offline, on your PC / Kaggle)
 ├─ food: photos → ConvNeXt-Tiny → pakistani_food_model.pth
 └─ sugar: HUPA-UCM → features/labels → Random Forest + quantile boosting → .joblib
```

---

## Final check
If you can explain these 8 things without looking, you understand the project:

1. How the backend knows who the user is (JWT, `get_current_user`).
2. Why a meal is never saved twice (`client_id`, `save_once`, unique index).
3. How a photo becomes carbs (job → ConvNeXt → nutrition table → portion).
4. The bolus formula and what IOB is.
5. Why every dose is tested on a simulated curve, and why it can only go down.
6. How the spike model was trained and tested fairly (labels, patient-level folds).
7. What the voice score is and why it never changes a dose.
8. How the app works offline.

Back to [Start here](00-START-HERE.md)
