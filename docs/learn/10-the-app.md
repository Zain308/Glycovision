# Lesson 10: The phone app

**Goal:** understand how the Expo app is organised: screens and routing, login, the one
file that talks to the backend, and offline mode.

**Files to open (all inside `glycovision-app/`):**
- [app.json](../../glycovision-app/app.json), [package.json](../../glycovision-app/package.json)
- [app/_layout.tsx](../../glycovision-app/app/_layout.tsx)
- [app/(tabs)/_layout.tsx](../../glycovision-app/app/%28tabs%29/_layout.tsx)
- [lib/config.ts](../../glycovision-app/lib/config.ts)
- [lib/supabase.ts](../../glycovision-app/lib/supabase.ts)
- [services/api.ts](../../glycovision-app/services/api.ts)
- [lib/offline.ts](../../glycovision-app/lib/offline.ts)
- [lib/useOfflineSync.ts](../../glycovision-app/lib/useOfflineSync.ts)

---

## 1. The tools

| Tool | What it is |
|---|---|
| **React Native** | write the app in TypeScript/React; it becomes a real Android/iOS app |
| **Expo** (SDK 58) | ready-made parts (camera, audio, files, notifications) + build service (EAS) |
| **Expo Router** | **the folder `app/` is the list of screens**. A file = a screen. |

## 2. Folders

```
glycovision-app/
  app/           screens (Expo Router: file name = URL)
    _layout.tsx      root: fonts, login check, offline sync, notifications
    (tabs)/          the 5 bottom tabs
      index.tsx        Home
      fitness.tsx      Fitness
      scanner.tsx      Scan (meal photo)
      bolus.tsx        Bolus (insulin estimate)
      profile.tsx      Profile
    login.tsx, voice.tsx, activity.tsx, workout.tsx, medicines.tsx, report.tsx,
    my-data.tsx, delete-account.tsx, library.tsx, reminders.tsx, notifications.tsx,
    low-help.tsx     other pages, opened from the tabs
  components/    reusable UI pieces (charts, sheets, cards, gates)
  lib/           logic without UI (offline, health connect, notifications...)
  services/api.ts  the ONLY file that calls the backend
  constants/     colours and theme
  modules/       a small native module
  __tests__/     Jest tests
```

**Routing rule:** `app/report.tsx` is opened with `router.push('/report')`.
A folder in brackets like `(tabs)` is a **group**: it organises files but does not
appear in the URL.

## 3. The root: `app/_layout.tsx`

Runs first, every time the app opens:
1. Loads fonts; keeps the splash screen until they are ready.
2. `useAuthSession()`:
   - reads the saved login from the phone (`storedSession()`), so the app **opens
     without internet**
   - listens to Supabase (`onAuthStateChange`) for sign-in and sign-out
3. **No session → shows `LoginScreen` directly**, so the tabs (which load data) never
   start without a login.
4. `useOfflineSync(userId)`: uploads entries waiting on the phone (section 6).
5. `listenForTaps`: tapping a notification opens its screen.
6. With a session: shows the tabs, wrapped in `DisclaimerGate` (the user must accept
   the medical disclaimer), `OfflineBanner` and `AutoVoiceCheck`.

`ErrorBoundary` shows a calm "Try again" page instead of a red crash screen.

## 4. Config and login

`lib/config.ts` reads `.env`:
- `EXPO_PUBLIC_API_URL`: backend address
- `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`

Everything `EXPO_PUBLIC_` ends up **inside the app**, so it must not be a secret.
The anon key is designed to be public. The service-role key must **never** be here.

`lib/supabase.ts` creates the Supabase client. It stores the session in
**AsyncStorage** (the phone's small key-value storage) and refreshes the token
automatically. `flowType: 'pkce'` is for Google sign-in (`lib/googleSignIn.ts`).

## 5. Talking to the backend: `services/api.ts`

Every screen calls functions from here, e.g. `getDashboardSummary()`, `logBg(140)`,
`analyzeMeal(uri)`, `getCarePlan(60)`. Inside, four helpers matter:

**`fetch` (its own version):**
- gives up after 20 s (60 s for uploads)
- retries a GET once after 0.8 s
- throws `OfflineError` with a plain message when there is no connection

**`authHeaders()`:** gets the session from Supabase and returns
`{ Authorization: "Bearer <token>" }`. If the token can't be renewed (password
changed, account removed), it sends the user back to login.

**`read(...)` for GET screens:** asks the server. If offline, shows the **last saved
copy** (`keepCopy` / `copyOf`) with a "saved at ..." note. Forecasts and doses are
**never** shown from a copy, because an old one is unsafe.

**`log(...)` for entries:** does not call the server directly. It hands the entry to
the **outbox** (`send` in `lib/offline.ts`).

**`analyzeMeal`:** uploads the photo with `FileSystem.uploadAsync` (multipart), gets
a `job_id`, then polls `/analysis-status/{job_id}` every 3 s (up to about 5 minutes).
This is the other half of lesson 05.

## 6. Offline mode: `lib/offline.ts`

```
User logs a reading
   │
   ▼
send(): give it an id, save it in the OUTBOX on the phone (AsyncStorage)
   │
   ▼
flush(): upload waiting entries one by one
   ├─ ok           → remove from outbox
   ├─ no internet  → stop, try later
   ├─ "later" (5xx, 429, 408) → skip for now, keep it
   └─ refused (4xx) → move to "problems" so the user sees why
```

The uploader (in `api.ts`, `setUploader`) adds:
- `client_id` = the entry's id → the server's `save_once` never stores it twice
- `age_seconds` = how long it waited → the server stores the real time

It also checks the signed-in user is the same as the entry's owner, so one person's
entry is never uploaded with another person's login.

`requireSynced()`: **before any dose calculation, every waiting entry must be on the
server.** Otherwise the insulin math would miss a meal or a dose.

`useOfflineSync` (in the root layout) listens to the network (`NetInfo`), uploads when
the phone is back online, when the app comes to the front, and every 30 s.

## 7. Other `lib/` files (read when you need them)

| File | Job |
|---|---|
| `healthConnect.ts`, `backgroundSync.ts`, `stepRecorder.ts` | read Health Connect, sync in background, count steps live |
| `notifications.ts`, `inbox.ts`, `reminders` screen | reminders and the in-app inbox |
| `autoVoice.ts` | short automatic voice clips while the app is open |
| `forecast.ts`, `glucose.ts`, `portion.ts` | helpers for charts, units and portions |
| `errors.ts`, `authErrors.ts` | turn server errors into plain words |
| `profileCheck.ts`, `body.ts` | is the profile complete? body numbers |

---

## Try it yourself
1. Run `start-app.cmd` and open the app in Expo Go. Turn on airplane mode, log a
   reading, turn it off. Watch the banner and check the reading reaches the server.
2. Open `app/(tabs)/scanner.tsx` and find where it calls `analyzeMeal`.
3. Run the app tests: `cd glycovision-app` then `npx jest __tests__/offline.test.ts`.

## Check yourself
1. Which file would you change to add a new screen at `/sleep`?
2. Why must the service-role key never be in the app's `.env`?
3. What do `client_id` and `age_seconds` do?
4. Why must the outbox be empty before a dose is calculated?

Next: [Lesson 11: Tests and deployment](11-tests-deploy.md)
