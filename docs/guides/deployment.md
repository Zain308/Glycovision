# Deployment guide

Everything runs on free tiers.

| Part | Where | Address |
|---|---|---|
| Server | Hugging Face Space `zyynn/glycovision-api` | https://zyynn-glycovision-api.hf.space |
| Database and sign-in | Supabase | Project dashboard |
| Android app | EAS Build (Expo) | APK link from each build |

## Server: Hugging Face Space

The Space uses the **Gradio SDK** (free). `app.py` starts the same FastAPI app as `main.py` and adds a small status page.

### Release a new server version

From `glycovision-backend`:

```powershell
# 1. Assemble only what the server needs (no .env, tests, datasets or venv)
.\venv\Scripts\python.exe scripts\build_hf_space.py E:\Glycovision\deploy\hf-space

# 2. Upload (log in once with: hf auth login)
hf upload zyynn/glycovision-api E:\Glycovision\deploy\hf-space . --repo-type space
```

The Space rebuilds by itself. Check `/health`, then `/docs`.

### Settings that must stay in place

| Setting | Why |
|---|---|
| Secrets `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Set in the Space settings, never in files |
| `import spaces` before `torch` in `app.py` | Otherwise the Space refuses to start |
| `GRADIO_SSR_MODE=false` | Otherwise Gradio's Node server takes the port |
| `USE_OLLAMA_FALLBACK=false` | No Ollama on the Space |
| Compressed spike models (`scripts/compress_models.py`) | A free Space holds at most 1 GB |

A free Space **sleeps** when idle. Open `/health` a minute before a demo.

### Another server

`glycovision-backend/Dockerfile` runs the same server anywhere Docker runs (Python 3.14, ffmpeg, CPU-only PyTorch, port 7860). Copy the model files in first (see the [setup guide](setup.md#model-files)).

## Database changes

Run any new file in `glycovision-backend/sql/` in Supabase **before** uploading a server that needs it. See the [database guide](database.md).

## Android app: EAS Build

`eas.json` has two profiles:

| Profile | Builds | For |
|---|---|---|
| `preview` | APK | Testers and demos (install from a link) |
| `production` | App bundle | Google Play |

`EXPO_PUBLIC_*` values for builds are stored on EAS (environment `preview` / `production`), not read from your local `.env`.

### Build an APK

1. Raise `version` and `android.versionCode` in `glycovision-app/app.json`.
2. From the folder that holds eas-cli (kept outside the app, in `E:\Glycovision\tools\eas`):

   ```powershell
   $env:EAS_NO_VCS = "1"
   $env:EAS_PROJECT_ROOT = "E:/Glycovision/glycovision-app"
   npx eas build --profile preview --platform android --non-interactive
   ```

   Without `EAS_PROJECT_ROOT`, eas-cli packs the whole repository (about 1 GB) and the upload fails.

3. Share the APK link from the build page and update `CHANGELOG.md`.

## Release checklist

- [ ] CI is green on `main`
- [ ] Database migrations run
- [ ] Server uploaded, `/health` answers
- [ ] APK built with a new `versionCode`
- [ ] Sign-up, password reset and one meal → dose flow tried on a phone
- [ ] `CHANGELOG.md` updated and a GitHub release created with tag `vX.Y.Z`
