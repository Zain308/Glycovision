# Database guide

GlycoVision stores everything in Supabase Postgres. Sign-in is Supabase Auth: every table's `user_id` is the user's id from `auth.users`.

## How access works

- The **server** uses the service-role key and filters every query by the signed-in user's id, which comes from the verified login token.
- The **app** never talks to the tables directly; it only calls the server.
- Row-level security is on for every table the migrations create, with "own rows only" read policies, as a second line of defence.

## Tables

| Table | Holds | Created by |
|---|---|---|
| `profiles` | Name, diabetes type, ICR, ISF, target, DIA, body details, goals | Original setup ¹ |
| `bg_readings` | Blood sugar readings (`source`: manual or health_connect) | Original setup ¹ |
| `meals` | Meals with carbs, protein, fat, calories | Original setup ¹ |
| `bolus_logs` | Insulin doses | Original setup ¹ |
| `stress_logs` | Voice check results | Original setup ¹ |
| `voice_baselines` | Each person's voice baseline | Original setup ¹ |
| `training_samples` | Forecast training snapshots | Original setup ¹ |
| `health_samples` | Steps, heart rate, active minutes in time buckets | `2026-11-23_health_flow.sql` |
| `activity_logs` | Walks and workouts | `2026-11-23_health_flow.sql` |
| `health_daily` | Daily step, distance and calorie totals | `2026-11-23_fitness.sql` |
| `health_sessions` | Sleep and exercise sessions | `2026-11-23_fitness.sql` |
| `vitals` | Weight, blood pressure, HbA1c, sleep hours | `2026-11-23_fitness.sql` |
| `medicines` | Prescription list and times | `2026-11-24_care.sql` |
| `medicine_logs` | Taken / skipped per day and time | `2026-11-24_care.sql` |

¹ These tables were created in the Supabase dashboard when the project started and have no migration file yet. Adding a `2026-11-01_base.sql` that creates them (with `on delete cascade` from `auth.users`) is on the to-do list, so a new project can be built from the repo alone.

## Running the migrations

In Supabase: **SQL Editor → New query → paste the file → Run.** Run them **in this order**:

1. `glycovision-backend/sql/2026-11-23_health_flow.sql`
2. `glycovision-backend/sql/2026-11-23_fitness.sql`
3. `glycovision-backend/sql/2026-11-24_care.sql`
4. `glycovision-backend/sql/2026-11-25_offline.sql`

Every file is safe to run twice and never deletes data.

## Offline uploads: exactly once

`2026-11-25_offline.sql` adds a `client_id` column and a unique index on `(user_id, client_id)` to `bg_readings`, `meals`, `bolus_logs`, `activity_logs` and `vitals`. The phone gives every entry an id; the server skips an id it already has, and the unique index catches two copies that arrive at the same moment. Until this migration is run, the server refuses delayed uploads (HTTP 503) instead of risking a doubled insulin dose.

## Adding a migration

- Name it `YYYY-MM-DD_topic.sql` and say at the top which file it must run after.
- Use `if not exists` / `if exists` so it is safe to run twice.
- Never drop a column or table that holds patient data in the same release that stops using it.
- Enable row-level security on every new table and add an "own rows" policy.
- If the server needs the change, make it fail safe until the migration has run (see `services/entries.py`).
- Add the new table to `USER_TABLES` in `services/care_store.py`, so export and account deletion include it.
