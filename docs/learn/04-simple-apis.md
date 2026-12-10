# Lesson 04: Simple APIs

**Goal:** read the easy routers line by line: profile, blood sugar and the home screen.
After this lesson you can read any router alone.

**Files to open:**
- [routers/profile.py](../../glycovision-backend/routers/profile.py)
- [routers/bg.py](../../glycovision-backend/routers/bg.py)
- [routers/dashboard.py](../../glycovision-backend/routers/dashboard.py)

---

## 1. Anatomy of a router file

```python
router = APIRouter(prefix="/api/v1", tags=["Profile"])

@router.get("/profile")
def get_profile(user_id: str = Depends(get_current_user)):
    ...
```

- `prefix="/api/v1"`: every URL in this file starts with it.
- `tags`: the group name on the `/docs` page.
- `@router.get("/profile")`: "when someone sends GET /api/v1/profile, run this function".
- `main.py` adds the router with `app.include_router(profile.router)`.

## 2. Profile: `routers/profile.py`

### `GET /api/v1/profile`
```python
profile = get_profile_row(db, user_id)
if profile is None:
    raise HTTPException(status_code=404, detail="Profile not found")
return profile
```
`raise HTTPException(...)` stops the function and sends that error code to the app.

### `PUT /api/v1/profile`
```python
update_data = payload.model_dump(exclude_unset=True, mode="json")
```
**`exclude_unset=True` is the key line.** If the app only sends `{"weight_kg": 70}`,
then only `weight_kg` is updated. Without it, every other field would become `None`
and the user's ICR and ISF would be erased.

Then:
```python
res = db.table("profiles").update(update_data).eq("id", user_id).execute()
if not res.data:                  # no row was updated, so no profile exists yet
    res = db.table("profiles").insert({"id": user_id, **update_data}).execute()
```
"Update, and if nothing was there, create it." This pattern is called an **upsert**.

## 3. Blood sugar: `routers/bg.py`

| Endpoint | What it returns |
|---|---|
| `POST /log-bg` | saves one reading with `save_once` (lesson 02) |
| `GET /bg-readings` | today's readings, newest first. "Today" = user's local day. |
| `GET /bg-history?hours=24` | the last N hours (1 to 720), **oldest first** so charts can draw left to right |

`hours: int = Query(default=24, ge=1, le=720)` means a URL parameter like
`/bg-history?hours=48`. FastAPI checks it is between 1 and 720.

## 4. Home screen: `routers/dashboard.py`

### `GET /dashboard-summary`
1. Reads today's `meals`, `bolus_logs` and `bg_readings`.
2. Adds them up:
```python
"total_carbs_today": round(sum(m["carbs"] for m in meals), 1),
"total_insulin_today": round(sum(b["dose_units"] for b in bolus_logs), 1),
"latest_bg": bg_readings[0]["value"] if bg_readings else None,
```
3. **Time in range** = share of today's readings between 70 and 180 mg/dL:
```python
in_range = sum(1 for r in bg_readings if 70 <= r["value"] <= 180)
time_in_range_pct = round(in_range / len(bg_readings) * 100)
```

### `GET /timeline-today`
Takes up to 30 meals, 30 doses and 30 readings from today, turns each into the same
shape (`type`, `title`, `detail`, `logged_at`), puts them in one list, sorts by time
(newest first) and returns the first 30. The app draws this as the home timeline.

### `DELETE /entries/{kind}/{entry_id}`
```python
ENTRY_TABLES = {"bg": "bg_readings", "meal": "meals", "insulin": "bolus_logs"}
```
- `{kind}` and `{entry_id}` are **path parameters**: `DELETE /entries/meal/42`.
- It first checks the row exists **and belongs to this user**, then deletes it.
- Unknown kind or someone else's row → 404. A user can never delete another user's data.

## 5. The pattern you will see everywhere

```
1. get user_id from the token          (Depends(get_current_user))
2. check the input                     (Pydantic schema / Query)
3. read the profile if needed          (get_profile_row)
4. query tables with .eq("user_id")    (get_db())
5. calculate something                 (here, or in services/)
6. return a dict                       (becomes JSON)
```

---

## Try it yourself
1. In `/docs`, press **Authorize** and paste a token. (Get one by signing in on the
   app, or with a dev script in `scripts/`.)
2. Call `PUT /profile` with `{"target_bg": 110}`, then `GET /profile`. Only `target_bg` changed.
3. Call `POST /log-bg` with `{"value": 150}`, then `GET /dashboard-summary`.

## Check yourself
1. What would go wrong without `exclude_unset=True`?
2. Why does `/bg-history` sort oldest first?
3. How is "time in range" calculated?
4. Why does `delete_entry` check `.eq("user_id", user_id)` before deleting?

Next: [Lesson 05: Meal photo to carbs](05-meal-photo.md)
