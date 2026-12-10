# Lesson 09: Health, fitness, medicines and the care plan

**Goal:** understand how phone/watch data reaches the server, how fitness numbers are
made, how medicines work, and how the **care plan** joins everything together.

**Files to open:**
- [routers/health.py](../../glycovision-backend/routers/health.py)
- [routers/fitness.py](../../glycovision-backend/routers/fitness.py)
- [routers/care.py](../../glycovision-backend/routers/care.py)
- [services/fitness.py](../../glycovision-backend/services/fitness.py) (read the top comment)
- [services/fitness_store.py](../../glycovision-backend/services/fitness_store.py)
- [services/body_metrics.py](../../glycovision-backend/services/body_metrics.py)
- [services/activity_advice.py](../../glycovision-backend/services/activity_advice.py)
- [services/care_plan.py](../../glycovision-backend/services/care_plan.py)
- [services/plan_links.py](../../glycovision-backend/services/plan_links.py)

---

## 1. Health Connect sync: `POST /health-sync`

**Health Connect** is Android's shared store for health data (steps, heart rate, sleep,
weight, even glucose from some meters). The app reads it (`lib/healthConnect.ts`,
`lib/backgroundSync.ts`) and sends one big request:

```json
{ "samples": [...], "sessions": [...], "days": [...], "vitals": [...], "glucose": [...] }
```
(`HealthSyncRequest` in `models/schemas.py`, with maximum list sizes.)

The server:
1. **Filters bad data**: older than 7 days, in the future, heart rate outside 25–250.
2. **Saves 5-minute samples** in `health_samples`. The primary key
   `(user_id, kind, bucket_start)` means re-sending the same data does not double it.
3. **Imports glucose** readings into `bg_readings` with `source = 'health_connect'`.
4. Saves sleep/workout **sessions**, **vitals**, and **day totals**. Each is in its own
   `try`, so one failure does not lose the others.
5. Recomputes the touched days in the **background**
   (`background.add_task(fitness_store.save_days, ...)`). FastAPI's `BackgroundTasks`
   runs after the answer is sent, so the phone does not wait.

## 2. Fitness numbers: `services/fitness.py`

This file is **pure functions** (no database). The database part is `fitness_store.py`.
That split makes it easy to test.

The rules (each one has its source in the top comment):
| Rule | Value |
|---|---|
| Move Minute | a minute with 30+ steps (Google Fit) |
| Heart Points | 1 per moderate minute (100 steps/min), 2 per vigorous (130) |
| Weekly goal | 150 Heart Points (WHO / ADA: 150 min moderate activity) |
| Sitting | a break every 30 minutes (ADA 2016) |
| Steps | under 5,000 = sedentary, 10,000+ = active |
| Calories | `MET × weight kg × hours` (Compendium of Physical Activities) |

`GET /fitness` → `build_fitness(user_id)` gives today, week, streak, sleep, vitals and
"what activity does to your sugar" (`sugar_effect`).
`POST /vitals`, `DELETE /vitals/{id}`, `DELETE /activity/{id}` manage typed-in values.
`POST /log-activity` saves an activity with `save_once` (lesson 02).

## 3. Body: `services/body_metrics.py`

- **BMI** groups use the **WHO Asian cut-offs (23 and 27.5)**, because South Asian
  patients have risk at a lower BMI.
- **BMR** (calories at rest) uses the **Mifflin-St Jeor** equation.
- Daily energy = BMR × an activity factor chosen from steps.
- Not shown under age 18.

## 4. Medicines: `routers/care.py`

| Endpoint | What it does |
|---|---|
| `GET /medicines` | list + today's doses + adherence |
| `POST /medicines` | add (max 40 active) |
| `PUT /medicines/{id}` | change |
| `DELETE /medicines/{id}` | sets `active = false`. History stays for the doctor report. This is a **soft delete**. |
| `POST /medicines/{id}/log` | mark a time as taken / skipped / undo (`status: null`). The time must be one of the medicine's times. |

`MedicineRequest` checks times look like `08:00` with a regex and sorts them.

## 5. Report, export, delete account

| Endpoint | What it does |
|---|---|
| `GET /report?days=14` | doctor report: glucose summary, time in range, lows, insulin and carbs per day, medicine adherence (`services/report.py`) |
| `GET /export` | all the user's data as JSON (the user's right to their data) |
| `POST /delete-account` with `{"confirm": "DELETE"}` | deletes everything, then the login (lesson 03) |

`confirm: Literal["DELETE"]` means the request **must** contain the word DELETE, so an
accidental call cannot delete an account.

## 6. The care plan: `GET /care-plan?carbs=60`

This is your supervisor's flow (see the top comment of `care_plan.py`):

```
INPUTS: sugar, food, stress, activity, body
            │
            ▼
1. FORECAST  next 60 min: direction, size, range         (lesson 07, forecast v2)
2. INSULIN   only for people on rapid mealtime insulin   (lesson 06, insulin_plan)
3. ACTIVITY  for everyone, aware of the dose and IOB     (activity_advice.py)
```

`build_care_plan(user_id, carbs)`, step by step:
1. Load the profile and the **context** (recent readings, meals, doses, wearable data).
2. Today's activity summary.
3. **Stress gauge** (lesson 08). If it fails, the plan continues without it.
4. `stress_shift`: how much stress may move the forecast, using only this patient's
   own measured effect, at most 30 mg/dL. **It never changes the dose.**
5. **Forecast** with the planned carbs.
6. **Insulin plan** (uses the forecast: e.g. a likely low holds back a correction).
7. **Activity plan** (`activity_advice.py`), safety first:
   - below 70 → no activity, treat the low
   - below 100 and on insulin → eat about 15 g carbs first
   - above 250 and on insulin → check ketones first; above 300 → follow your care plan
   - insulin active or just suggested → only gentle options + "recheck"
8. **Inputs and links** (`plan_links.py`): for the app's diagram, each arrow says what
   that input is doing now, e.g. "Food → Forecast: +35 mg/dL". The arrow
   stress → insulin always says **"not used"**.
9. `recheck_minutes`: when to measure again.
10. `events`: food, insulin and activity from the last hour, for the shared timeline.

---

## Try it yourself
1. Call `GET /care-plan` with no carbs, then with `?carbs=60`. Compare `forecast` and `insulin`.
2. Read `services/plan_links.py` and find the line for stress → insulin.
3. Call `GET /body-metrics` after setting height and weight in your profile.

## Check yourself
1. Why are re-sent health samples not doubled?
2. Why is deleting a medicine a "soft delete"?
3. In which order does the care plan build its 3 outputs, and why that order?
4. Which BMI cut-offs are used, and why?

Next: [Lesson 10: The phone app](10-the-app.md)
