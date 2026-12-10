# Lesson 06: Insulin math

**Goal:** understand how the app estimates an insulin dose, what "insulin on board"
is, and how every dose is tested on a simulated sugar curve before it is shown.

> Everything here is a **research prototype**, not medical advice. The code says so
> in every answer (`disclaimer`). Keep this in mind when you present it.

**Files to open:**
- [services/bolus_engine.py](../../glycovision-backend/services/bolus_engine.py)
- [services/iob_engine.py](../../glycovision-backend/services/iob_engine.py)
- [services/dose_simulator.py](../../glycovision-backend/services/dose_simulator.py)
- [routers/bolus.py](../../glycovision-backend/routers/bolus.py)
- [services/care_plan.py](../../glycovision-backend/services/care_plan.py) (`insulin_plan`, `test_calculator_dose`)

---

## 1. Three numbers from the profile

| Name | Meaning | Example |
|---|---|---|
| **ICR** (insulin-to-carb ratio) | 1 unit covers this many grams of carbs | 10 → 60 g needs 6 u |
| **ISF** (insulin sensitivity factor) | 1 unit lowers sugar by this many mg/dL | 50 |
| **Target BG** | the sugar we aim for | 110 |
| **DIA** | hours insulin keeps working (3 to 8) | 4 |

## 2. The formula: `services/bolus_engine.py`

```
carb dose  = carbs / ICR
correction = (current BG - target) / ISF      (never below 0)
dose       = carb dose + correction - IOB     (never below 0)
```

Example: 60 g carbs, BG 200, target 110, ICR 10, ISF 50, IOB 1 u
- carb dose = 60 / 10 = **6.0**
- correction = (200 - 110) / 50 = **1.8**
- dose = 6.0 + 1.8 - 1.0 = **6.8 u**

**Safety rules in the code:**
| Rule | Effect |
|---|---|
| BG below 70 | dose = 0 + "Low glucose detected" |
| IOB above 5 | warning: insulin stacking risk |
| dose above 15 u (`MAX_PROTOTYPE_DOSE`) | capped at 15 + warning |
| BG above 250 | warning: see a clinician |

Voice/stress **never** changes the dose. That rule is written in the code comments.

## 3. Insulin on board (IOB): `services/iob_engine.py`

After you inject, insulin works slowly over hours. **IOB** = how much of your past
doses is still working right now. If you ignore it, you inject again on top
("stacking") and can go dangerously low.

`iob_fraction_remaining(minutes_ago, dia_minutes, peak_minutes=75)` gives the share
still active. It uses the **exponential insulin curve** used by OpenAPS/Loop
(open-source artificial pancreas systems):
- 0 minutes ago → 1.0 (all of it)
- at DIA → 0.0 (used up)
- strongest effect around 75 minutes

`calculate_current_iob(user_id, dia_hours)`:
```python
doses = bolus_logs from the last DIA hours
total = sum(dose_units × fraction_remaining(minutes_ago))
```

`effective_dia_hours` clamps DIA to 3–8 hours. Why? The curve formula divides by
`(1 - 2 × peak / dia)`. With a 75-minute peak and DIA of 150 minutes that is
division by zero. So DIA must stay above 2.5 hours; 3 is the safe minimum.

## 4. The dose test: `services/dose_simulator.py`

**Idea:** before showing a dose, play the next hours forward and check the sugar
never falls too low. If it would, lower the dose. **It can only lower, never raise.**

`simulate(...)` makes a point every 5 minutes until the insulin and carbs are used up:
```
bg(t) = start BG
      + carbs absorbed by time t × ISF / ICR      (food pushes sugar up)
      - insulin used by time t × ISF               (insulin pulls it down)
```
- Carbs absorb over **3 hours**, fastest at **45 minutes** (`carb_fraction_absorbed`).
- Insulin uses the same curve as IOB.

`check_dose(...)`:
```python
while units > 0 and unsafe(run(units)):
    units = round(units - 0.1, 1)          # lower by 0.1 u and try again
```
"Unsafe" = the lowest point goes under **80 mg/dL** (`SAFE_MIN`), or under 100 if the
person was active recently (activity keeps lowering sugar).

**Why simulate the full DIA and not only 60 minutes?** With a 4-hour DIA, only about a
quarter of a dose has worked after 1 hour. Choosing a dose to flatten only the next
hour would give about four times too much insulin.

**Why not use the ML forecast to choose a dose?** The ML model learned from patients
who inject more when they eat more. It cannot know what a *different* dose would do.
So doses always come from the insulin curve, never from the ML model.

Only **rapid-acting** insulin fits this curve (`INSULIN_INFO`). For regular or
premixed insulin the app shows no dose and says "follow your doctor's dose".

## 5. The APIs

| Endpoint | What it does |
|---|---|
| `POST /calculate-intervention` | formula → dose test (`test_calculator_dose`) → adds stress advice if a recent voice check exists |
| `GET /current-iob` | current IOB and DIA |
| `POST /log-bolus` | saves a dose the user really took (`save_once`) |

`test_calculator_dose` also checks the profile: if the user does not take mealtime
insulin, or uses an unsupported insulin, the dose is set to 0 with a clear message.

## 6. The care plan version: `insulin_plan` in `services/care_plan.py`

The newer "care plan" screen (lesson 09) uses the same pieces, with more checks, in
this order:

1. no mealtime insulin → `not_needed`
2. profile missing insulin type / ICR / ISF / target → `setup`
3. unsupported insulin type → `unsupported`
4. no recent sugar reading → `need_reading`
5. BG below 70 → `blocked_low` ("treat the low first")
6. formula dose (bolus engine)
7. no carbs and a likely low (≥ 20%) → `hold` (no correction)
8. dose test on the curve
9. less than 0.5 u → `none_needed` (most pens can't give less)
10. otherwise → `dose`, with "starts in 10–20 min, strongest after 1–2 h"

It also finds an **uncovered meal**: a meal eaten in the last hour with no dose
around it, and includes its carbs.

---

## Try it yourself
1. Do the example in section 2 by hand, then call `POST /calculate-intervention` in
   `/docs` with the same numbers. Compare.
2. Read `tests/test_bolus_engine.py` and `tests/test_iob_engine.py`. Tests are the best
   "examples with answers".
3. Change BG to 65 and call it again. What does `safety_flags` say?

## Check yourself
1. Write the bolus formula from memory.
2. What is IOB and why is it subtracted?
3. Why can the dose test only lower a dose?
4. Why is DIA never allowed below 3 hours?

Next: [Lesson 07: Spike prediction and forecast](07-spike-ml.md)
