# Lesson 03: The database

**Goal:** know every table, what one row means, and the safety rules around them.

**Files to open:**
- [sql/2026-11-23_health_flow.sql](../../glycovision-backend/sql/2026-11-23_health_flow.sql)
- [sql/2026-11-23_fitness.sql](../../glycovision-backend/sql/2026-11-23_fitness.sql)
- [sql/2026-11-24_care.sql](../../glycovision-backend/sql/2026-11-24_care.sql)
- [sql/2026-11-25_offline.sql](../../glycovision-backend/sql/2026-11-25_offline.sql)
- [services/care_store.py](../../glycovision-backend/services/care_store.py) (look for `USER_TABLES`)

---

## 1. What Supabase is

Supabase = a **Postgres** database + a **login service** (`auth.users`) + an automatic
web API on top of the tables. GlycoVision uses it in two ways:

| Who | Key used | What it can do |
|---|---|---|
| Phone app | **anon key** (public, inside the app) | Sign in / sign up only. RLS blocks reading tables. |
| Backend | **service-role key** (secret, only in backend `.env`) | Everything. Ignores RLS. |

## 2. How the tables were made

There are two groups:

1. **The first tables** (`profiles`, `bg_readings`, `meals`, `bolus_logs`,
   `stress_logs`, `voice_baselines`, `training_samples`) were made by hand in the
   Supabase dashboard at the start. They have **no SQL file** in the repo. Their
   columns below come from the code that reads and writes them.
2. **Later tables and columns** come from the 4 files in `sql/`. You run each one
   once, in order, in Supabase: SQL Editor → New query → paste → Run.
   They use `if not exists`, so running one twice does no harm.

## 3. Every table

Almost every table has `user_id uuid references auth.users(id) on delete cascade`.
That means: the row belongs to one login, and if the login is deleted the row goes too.

### Core tables

| Table | One row means | Main columns |
|---|---|---|
| `profiles` | one user's settings | `id` (= user id), `full_name`, `diabetes_type`, `icr`, `isf`, `target_bg`, `dia_hours`, `timezone`, `sex`, `birth_year`, `height_cm`, `weight_kg`, `mealtime_insulin`, `insulin_type`, `disclaimer_accepted_at`, `step_goal`, `heart_goal` |
| `bg_readings` | one blood sugar reading | `id`, `user_id`, `value` (mg/dL), `logged_at`, `source` (`manual` or `health_connect`), `client_id` |
| `meals` | one eaten meal | `id`, `user_id`, `food_name`, `carbs`, `protein`, `fat`, `calories`, `logged_at`, `client_id` |
| `bolus_logs` | one insulin dose taken | `id`, `user_id`, `dose_units`, `carbs`, `current_bg`, `logged_at`, `client_id` |
| `stress_logs` | one voice check | `user_id`, `stress_score`, `acoustic_score`, `f0_mean`, `f0_std`, `jitter`, `shimmer`, `hnr`, `voiced_ratio`, `quality`, `model_status`, `logged_at` |
| `voice_baselines` | a user's "normal voice" numbers | (lesson 08) |
| `training_samples` | rows made from the user's data for research | (lesson 07) |

Words: **ICR** = insulin-to-carb ratio (1 unit covers ICR grams of carbs).
**ISF** = insulin sensitivity factor (1 unit lowers sugar by ISF mg/dL).
**DIA** = duration of insulin action (hours insulin keeps working). Lesson 06 uses all three.

### From `2026-11-23_health_flow.sql`
| Table | One row means |
|---|---|
| `health_samples` | 5 minutes of one kind of data from Health Connect: `kind` (steps, heart_rate, active_kcal, distance_m, move_min, heart_pts), `bucket_start`, `value`. Primary key `(user_id, kind, bucket_start)`, so the same 5 minutes is stored once. |
| `activity_logs` | an activity typed in or a live workout: `activity`, `minutes`, later also `steps`, `distance_m`, `kcal` |

### From `2026-11-23_fitness.sql`
| Table | One row means |
|---|---|
| `health_daily` | one day's totals (steps, distance, heart points, resting heart rate...). Key `(user_id, day)` |
| `health_sessions` | one sleep or one workout from a watch |
| `vitals` | one weight / blood pressure / HbA1c / sleep value |

### From `2026-11-24_care.sql`
| Table | One row means |
|---|---|
| `medicines` | one medicine from the prescription: `name`, `dose`, `times` (like `{"08:00","20:00"}`), `active` |
| `medicine_logs` | "taken" or "skipped" for one medicine at one time on one day. Key `(medicine_id, day, time)` |

### From `2026-11-25_offline.sql`
Adds `client_id uuid` to `bg_readings`, `meals`, `bolus_logs`, `activity_logs`, `vitals`, plus:

```sql
create unique index if not exists meals_client on public.meals (user_id, client_id);
```

A **unique index** = the database itself refuses a second row with the same
`(user_id, client_id)`. This is the last safety net behind `save_once` (lesson 02).
`notify pgrst, 'reload schema'` tells Supabase's API to see the new column right away.

## 4. Safety rules inside the SQL

**Check constraints** stop bad data even if the code has a bug:

```sql
height_cm numeric check (height_cm between 80 and 250)
minutes int not null check (minutes between 1 and 600)
```

**Row Level Security (RLS)**:

```sql
alter table public.vitals enable row level security;
create policy "own vitals" on public.vitals for select using (auth.uid() = user_id);
```

- With RLS on, a table is locked by default.
- The policy allows **only reading your own rows** (`auth.uid() = user_id`).
- There is no insert/update policy, so the phone can never write directly.
  All writes go through the backend, which checks everything first.

## 5. Deleting an account

`services/care_store.py`:

```python
USER_TABLES = ("medicine_logs", "medicines", "vitals", "health_sessions", "health_daily",
    "health_samples", "activity_logs", "stress_logs", "voice_baselines",
    "training_samples", "bolus_logs", "meals", "bg_readings")

def delete_account(user_id):
    for table in USER_TABLES:
        db.table(table).delete().eq("user_id", user_id).execute()
    db.table("profiles").delete().eq("id", user_id).execute()
    db.auth.admin.delete_user(user_id)     # the login itself, last
```

Children first (`medicine_logs` before `medicines`), login last. If any step fails it
stops, so a login is never removed while data is left behind.

## 6. When the SQL was not run yet

The code is ready for this. Example in `services/entries.py`: if the `client_id`
column is missing, the server answers **503** "The server needs its database update"
instead of crashing. Then the phone keeps the entry and tries again later.

---

## Try it yourself
1. Open your Supabase project → Table Editor. Find each table from this lesson.
2. Open SQL Editor and run: `select kind, count(*) from health_samples group by kind;`
3. Open Authentication → Policies and find the `own vitals` policy.

## Check yourself
1. Why can the phone not insert a row straight into `meals`?
2. What does `on delete cascade` do?
3. Which two things stop a meal from being saved twice?
4. In which order must the 4 SQL files be run?

Next: [Lesson 04: Simple APIs](04-simple-apis.md)
