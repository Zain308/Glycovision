<div align="center">

<img src="glycovision-app/assets/images/icon.png" alt="GlycoVision logo" width="112" height="112">

# GlycoVision

**A diabetes companion for patients who use a finger-prick meter.**
Photo of the plate → carbs → a 60-minute sugar forecast → a safety-checked insulin estimate → safe activity advice.

[![CI](https://github.com/Zain308/Glycovision/actions/workflows/ci.yml/badge.svg)](https://github.com/Zain308/Glycovision/actions/workflows/ci.yml)
![Expo SDK 58](https://img.shields.io/badge/Expo-SDK%2058-000020?logo=expo&logoColor=white)
![React Native](https://img.shields.io/badge/React%20Native-0.88-61DAFB?logo=react&logoColor=black)
![FastAPI](https://img.shields.io/badge/FastAPI-0.141-009688?logo=fastapi&logoColor=white)
![Python 3.14](https://img.shields.io/badge/Python-3.14-3776AB?logo=python&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20Auth-3FCF8E?logo=supabase&logoColor=white)
![Licence](https://img.shields.io/badge/licence-all%20rights%20reserved-lightgrey)

[Features](#features) · [How it works](#how-it-works) · [Results](#results) · [Getting started](#getting-started) · [Documentation](#documentation) · [Roadmap](#roadmap)

</div>

> [!WARNING]
> **Research prototype, not a medical device.** GlycoVision gives estimates for education and research. It does not replace a doctor, and its insulin numbers are not prescriptions. Always follow the plan your diabetes care team gave you.

---

## Why GlycoVision

Most people with diabetes in Pakistan check their sugar with a finger-prick meter a few times a day. Continuous glucose monitors and insulin pumps cost more than most families can afford. Existing apps either only keep a logbook, ask for carbs in grams that patients can't estimate, or forecast only from a CGM stream.

GlycoVision is built for that patient. It works from **one finger-prick reading and a photo of the meal**, recognises **South Asian dishes**, and keeps every insulin suggestion inside the ratios the patient's doctor set.

## Features

| | Feature | What it does |
|---|---|---|
| 📷 | **Meal photo → carbs** | A ConvNeXt-Tiny model recognises 70 South Asian dishes. Carbs come from the Indian Food Composition Tables (INDB) with USDA as backup. When unsure, it shows its top 3 guesses instead of guessing. |
| 📈 | **60-minute forecast** | Low / likely / high sugar at 15, 30, 45 and 60 min, plus the chance of a spike and of a low. Physiology curves set the shape; gradient-boosted quantile models correct it. |
| 💉 | **Insulin estimate with a safety test** | Standard bolus formula (carbs ÷ ICR + correction − insulin on board), then the dose is played forward on the forecast and lowered if the curve would drop below 80 mg/dL (100 after activity). |
| 🚶 | **Activity advice** | Walk, snack first, check ketones or hold, based on current sugar and insulin still active. Steps, heart rate and sleep from Health Connect or the phone. |
| 🎙️ | **Voice stress check** | Praat voice features compared with the patient's own baseline (median / MAD robust z-score), confirmed by resting heart rate. |
| 💊 | **Medicines and reminders** | Prescription schedule, taken / skipped log and notifications. |
| 📶 | **Works offline** | Every entry is saved on the phone first and uploaded exactly once when the internet is back. Doses are blocked until pending entries are uploaded. |
| 🔐 | **Private by design** | Email code sign-in, per-user data, a full data export and one-tap account deletion. |

## How it works

```mermaid
flowchart LR
    subgraph Phone["📱 Expo app (React Native)"]
        UI[Screens] --> API[API client]
        API --> OUT[(Offline outbox)]
    end
    subgraph Server["🖥️ FastAPI on Hugging Face"]
        AUTH[JWT check via JWKS] --> R[Routers]
        R --> FOOD[Food model<br/>ConvNeXt-Tiny]
        R --> FC[Forecast<br/>curves + quantile GBMs]
        R --> DOSE[Bolus engine<br/>+ dose simulator]
        R --> VOICE[Voice analysis<br/>Praat]
    end
    subgraph DB["🗄️ Supabase"]
        PG[(Postgres)]
        SA[Auth + email codes]
    end
    API -- "Bearer token" --> AUTH
    OUT -- "client_id, age" --> R
    R --> PG
    UI -- "sign in" --> SA
```

**One meal, start to finish:** the patient logs a reading → photographs the plate → the server recognises the dish and looks up its carbs → the app works out insulin still active → the bolus formula suggests a dose → the dose simulator checks it against the forecast → the patient sees the dose, the forecast range and activity advice.

## Results

Measured on **patients the models never saw** (5-fold cross-validation grouped by patient).

**Forecast** (HUPA-UCM, 25 adults with type 1 diabetes, 121,787 examples). These numbers are for the finger-prick case: one reading, no CGM stream.

| Horizon | MAE (mg/dL) | "No change" baseline | Range coverage (target 80%) |
|---|---|---|---|
| 15 min | 7.3 | 9.2 | 80% |
| 30 min | 14.4 | 17.0 | 80% |
| 60 min | 25.9 | 29.2 | 81% |

Spike risk AUC **0.76** · low risk AUC **0.95**

**Food recognition** (v2): 70 dishes, 58,059 cleaned photos, group-aware split so near-duplicates never cross train and test. **Top-1 accuracy 90.3%** on the held-out test set.

**Tests:** 1,500+ backend tests (pytest) and 240+ app tests (Jest) run on every push.

## Tech stack

| Layer | Technology |
|---|---|
| Mobile app | Expo SDK 58, React Native 0.88, Expo Router, TypeScript |
| API | FastAPI, Pydantic, Uvicorn |
| Machine learning | PyTorch + timm (ConvNeXt-Tiny), scikit-learn (HistGradientBoosting, logistic regression), Praat via parselmouth |
| Data and auth | Supabase (Postgres, Auth with email codes, PKCE) |
| Hosting | Hugging Face Spaces (API), EAS Build (Android APK) |
| Quality | pytest, Jest, TypeScript, GitHub Actions |

## Repository layout

```
Glycovision/
├── glycovision-app/        Expo mobile app
│   ├── app/                Screens (file-based routing)
│   ├── components/         Reusable UI
│   ├── lib/                Offline outbox, auth, health, notifications
│   ├── services/api.ts     The one API client
│   └── __tests__/          Jest tests
├── glycovision-backend/    FastAPI server
│   ├── routers/            HTTP endpoints, grouped by feature
│   ├── services/           Business logic and models
│   ├── core/               Config, auth, database, rate limit
│   ├── ml/                 Training pipelines (food, forecast)
│   ├── sql/                Database migrations
│   ├── scripts/            Dev and deployment helpers
│   └── tests/              pytest suite
└── docs/                   Guides and the learning course
```

## Getting started

**Requirements:** Node 24, Python 3.14, a Supabase project, and Expo Go (SDK 58) or an Android phone.

```powershell
# Backend
cd glycovision-backend
python -m venv venv
.\venv\Scripts\python.exe -m pip install torch==2.13.0 torchvision==0.28.0 --index-url https://download.pytorch.org/whl/cpu
.\venv\Scripts\python.exe -m pip install -r requirements.txt
copy .env.example .env        # fill in the values
.\venv\Scripts\python.exe -m uvicorn main:app --reload --host 0.0.0.0 --port 8000

# App (second terminal)
cd glycovision-app
npm ci
copy .env.example .env        # fill in the values
npx expo start -c
```

On Windows you can also double-click `start-backend.cmd` and `start-app.cmd`. Trained model files are not in git; see the [setup guide](docs/guides/setup.md#model-files).

## Documentation

| Guide | For |
|---|---|
| [Setup](docs/guides/setup.md) | Running the app and the server on your own machine |
| [Database](docs/guides/database.md) | Tables, migrations and their order |
| [Sign-in emails](docs/guides/auth-emails.md) | Email codes and Gmail sending for Supabase Auth |
| [Deployment](docs/guides/deployment.md) | Hugging Face Space and the Android APK |
| [Testing](docs/guides/testing.md) | Running and writing tests |
| [Learn GlycoVision](docs/learn/00-START-HERE.md) | A 12-lesson course through the whole codebase |

API reference: run the server and open `http://localhost:8000/docs`.

## Roadmap

- [x] Meal photo → carbs for 70 South Asian dishes
- [x] Finger-prick forecast with a range and risk percentages
- [x] Dose safety simulator
- [x] Offline mode with exactly-once uploads
- [x] Voice stress check with personal baseline
- [x] Email-code sign-in, data export, account deletion
- [ ] Urdu interface
- [ ] Portion size from the photo
- [ ] Validation with Pakistani type 2 patients
- [ ] Optional two-factor sign-in

See the [changelog](CHANGELOG.md) for what changed in each release.

## Data sources and acknowledgements

- **HUPA-UCM Diabetes Dataset**: glucose, insulin, carbs and activity from people with type 1 diabetes, used to train the forecast.
- **Indian Food Composition Tables (INDB 2024.11)** and **USDA FoodData Central**: nutrition values.
- **Food photos**: Kaggle and Hugging Face South Asian food sets, Food-101 and Openverse, filtered with CLIP and checked by hand.
- **Models and tools**: ConvNeXt via [timm](https://github.com/huggingface/pytorch-image-models), [Praat](https://www.fon.hum.uva.nl/praat/) via parselmouth, the exponential insulin-activity curve used by OpenAPS and Loop.

Each dataset stays under its own licence. Datasets and trained weights are not included in this repository.

## Licence

Copyright © 2026 Muhammad Zain Ul Abideen. **All rights reserved.** The source is public for review and academic assessment only. See [LICENSE](LICENSE). For any other use, ask the author.

## Citation

If you refer to this work, please cite it using [CITATION.cff](CITATION.cff) (GitHub's "Cite this repository" button).

---

<div align="center">
Built by <a href="https://github.com/Zain308">@Zain308</a> as a final year project.
</div>
