# Setup guide

Run GlycoVision on your own machine: the server on your PC, the app on your phone.

## What you need

| Tool | Version | Notes |
|---|---|---|
| Python | 3.14 | The Hugging Face Space runs 3.12; both work |
| Node.js | 24 | Comes with npm |
| ffmpeg | any recent | For the voice check. On Windows, set `FFMPEG_PATH` and `FFPROBE_PATH` in `.env` if it is not on PATH |
| Supabase project | free tier | Database and sign-in |
| Phone | Android | With **Expo Go for SDK 58**, on the same Wi-Fi as the PC |

## 1. Get the code

```powershell
git clone https://github.com/Zain308/Glycovision.git
cd Glycovision
```

## 2. Set up the database

Create a Supabase project, then run the migrations in order. See the [database guide](database.md).

## 3. Server

```powershell
cd glycovision-backend
python -m venv venv

# CPU-only PyTorch first (about 200 MB instead of 2.5 GB), then everything else
.\venv\Scripts\python.exe -m pip install torch==2.13.0 torchvision==0.28.0 --index-url https://download.pytorch.org/whl/cpu
.\venv\Scripts\python.exe -m pip install -r requirements.txt

copy .env.example .env
```

Fill in `.env`:

| Setting | Where to find it |
|---|---|
| `SUPABASE_URL` | Supabase → Project Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | Same page, **service_role** key. Server only, never in the app |
| `USE_OLLAMA_FALLBACK` | `false` unless you run Ollama locally |
| `DEFAULT_TIMEZONE` | `Asia/Karachi` by default |

### Model files

Trained models are too large for git. Copy them from the public Hugging Face Space into `glycovision-backend/models/`:

```powershell
$base = "https://huggingface.co/spaces/zyynn/glycovision-api/resolve/main/models"
curl.exe -fL -o models\forecast\forecast.joblib "$base/forecast/forecast.joblib"
curl.exe -fL -o models\pakistani_food_model.pth "$base/pakistani_food_model.pth"
# Only for the older spike-risk endpoints (about 95 MB each):
foreach ($m in "glycovision_spike_app_final", "glycovision_spike_final", "glycovision_spike_sparse_final") {
  curl.exe -fL -o "models\spike_prediction\$m.joblib" "$base/spike_prediction/$m.joblib"
}
```

| File | Used by | Size |
|---|---|---|
| `models/forecast/forecast.joblib` | Forecast, care plan, dose simulator | 5 MB |
| `models/pakistani_food_model.pth` | Meal photo recognition | 112 MB |
| `models/spike_prediction/*.joblib` | Older spike-risk endpoints | ~95 MB each |

Without them the server still starts; the features that need them return an error, and their tests are skipped.

### Start the server

```powershell
.\venv\Scripts\python.exe -m uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

Check http://localhost:8000/health. The interactive API reference is at http://localhost:8000/docs.

On Windows you can double-click `start-backend.cmd` instead.

## 4. App

```powershell
cd glycovision-app
npm ci
copy .env.example .env
```

Fill in `.env`:

| Setting | Value |
|---|---|
| `EXPO_PUBLIC_API_URL` | `http://<your PC's Wi-Fi IP>:8000` (run `ipconfig`) |
| `EXPO_PUBLIC_SUPABASE_URL` | Same as the server |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Supabase → API → **anon** key (never the service-role key) |

Start it:

```powershell
npx expo start -c
```

Scan the QR code with Expo Go. On Windows, `start-app.cmd` also updates the IP in `.env` and clears Expo's cache for you.

## 5. Sign-in emails

New Supabase projects send a confirmation **link** that opens `localhost`. Switch to 6-digit codes with the [sign-in email guide](auth-emails.md).

## Troubleshooting

| Problem | Fix |
|---|---|
| Red screen "EXPO_PUBLIC_... is not set" | Restart Expo with `npx expo start -c`. Expo reads `.env` only at start |
| The app can't reach the server | Same Wi-Fi? Server running? Allow Python through the Windows firewall on **Private** networks |
| "Project is incompatible with this version of Expo Go" | Install Expo Go for SDK 58 |
| "Unable to resolve host ...supabase.co" | The free Supabase project is paused: restore it in the dashboard |
| Every request returns 401 | The app and server point at different Supabase projects |
| Voice check fails | ffmpeg is missing or `FFMPEG_PATH` is wrong |
