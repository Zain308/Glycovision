# Lesson 08: Voice and stress

**Goal:** understand how a 10-second voice recording becomes numbers, how the app
compares them to the user's normal voice, and how stress is used (and not used).

> **Safety rule you will see in every file:** stress changes the **advice**, never the
> insulin dose. The voice score is experimental, not a medical test.

**Files to open:**
- [routers/stress.py](../../glycovision-backend/routers/stress.py)
- [services/stress_engine.py](../../glycovision-backend/services/stress_engine.py)
- [services/voice_baseline.py](../../glycovision-backend/services/voice_baseline.py)
- [services/voice_deviation.py](../../glycovision-backend/services/voice_deviation.py)
- [services/stress_context.py](../../glycovision-backend/services/stress_context.py)
- [services/stress_pattern.py](../../glycovision-backend/services/stress_pattern.py)
- [services/stress_fusion.py](../../glycovision-backend/services/stress_fusion.py)

---

## 1. The flow

```
App records 8–15 s of speech (.m4a)
  │ POST /stress-analyze
  ▼
stress_engine.analyze_voice
  ├─ ffmpeg (pydub): .m4a → .wav
  ├─ Praat (parselmouth): pitch, jitter, shimmer, HNR, voiced share
  ├─ quality: good / acceptable / limited
  └─ acoustic score 0–1
  ▼
saved in `stress_logs`
  ▼
compared with the user's baseline → stress level: calm / possible / elevated
```

This is **not** a trained neural network. It is classic **signal processing** with
**hand-made rules**. That makes it explainable, which is good for a thesis.

## 2. The voice features (Praat)

**Praat** is a well-known speech-science program; `parselmouth` runs it from Python.

| Feature | Meaning in simple words |
|---|---|
| `f0_mean` | average pitch of the voice (Hz) |
| `f0_std` | how much the pitch moves |
| `pitch_cv` | `f0_std / f0_mean`: pitch movement compared to the normal pitch |
| `jitter` | tiny wobble in pitch from one vibration to the next |
| `shimmer` | tiny wobble in loudness |
| `hnr` | harmonics-to-noise ratio: a clear voice is high, a breathy/rough voice is low |
| `voiced_ratio` | share of frames with voiced sound |
| `speech_activity_ratio` | share of the clip that has speech, not silence (pydub) |

## 3. Quality first

If the clip is too short (< 4 s), too quiet, or has too little speech, quality is
`limited` and the app says "try again in a quieter place". Limited checks are **not**
used for stress decisions.

## 4. The acoustic score: `compute_acoustic_score`

Each feature goes into a band and gets points, then a weighted sum:

```python
score = pitch_component * 0.35      # pitch_cv: more movement → higher
      + hnr_component   * 0.35      # lower HNR → higher
      + voiced_component * 0.15     # fewer voiced frames → higher
      + activity_component * 0.15   # more silence → higher
```

Result 0–1: below 0.35 "lower variability", below 0.60 "moderate", else "higher".
The code calls it "acoustic variability", **not** "stress probability". That wording
is deliberate.

## 5. Everyone's voice is different: the baseline

A deep voice and a high voice give different numbers when both are calm. So the app
learns **this user's normal**.

`services/voice_baseline.py`:
- needs at least **5** good checks (`MIN_BASELINE_SAMPLES`), uses at most the last 30
- stores the **median** and **MAD** (median absolute deviation) of each feature in
  `voice_baselines`. Median and MAD are "robust": one strange recording does not
  move them much (the average and standard deviation would move a lot).

`services/voice_deviation.py`:
```
deviation = (today's value - usual median) / MAD
```
(with a minimum MAD, `MAD_FLOOR`, so a tiny MAD can't make a huge number)
- above **1.5** → mild change, above **3.0** → strong change

`is_probably_user`: automatic clips (recorded while the app is open) are kept only if
the pitch is within a few semitones of the user's usual pitch. Then another person in
the room is not counted as the patient.

## 6. From numbers to a stress level

**`stress_context.py`** (latest check only):
- uses the newest **reliable** check from the last **3 hours**
- with a baseline: the deviation decides `calm` / `possible` / `elevated`
- without a baseline: only a score ≥ 0.60 counts, and only as `possible`
- gives advice like "check your sugar more often, don't stack corrections"

**`stress_fusion.py`** (the stress gauge, voice + heart):
- heart rate counts **only when the person is still** (< 100 steps in 15 min). A fast
  heart after walking is exercise, which lowers sugar; a fast heart at rest can be stress.
- heart 15+ above resting → `raised` (1 point), 25+ → `high` (2 points)
- voice `possible` = 1 point, `elevated` = 2 points
- total ≥ 3 → `elevated`, ≥ 1 → `possible`, else `calm`

**`stress_pattern.py`** (over days):
1. **Ongoing stress?** Last 7 days: stressed on 3+ different days and in at least half
   the checks.
2. **What does stress do to *my* sugar?** Last 30 days: for each check, the reading
   before and the highest reading 1–3 hours after. Checks with a meal or insulin in that
   time are skipped (they would hide the effect). Compare the average rise after
   stressed checks with calm ones. A difference under 20 mg/dL = "no clear effect".
   The care plan's forecast may use this personal effect (lesson 07, "stress effect").

## 7. The APIs

| Endpoint | Returns |
|---|---|
| `POST /stress-analyze` (file, `auto`) | features, score, quality, comparison with baseline |
| `GET /voice-history?limit=10` | past checks |
| `GET /voice-baseline` | builds the baseline from past checks |
| `GET /voice-baseline/saved` | the saved baseline |
| `GET /stress-context` | current level + advice |
| `GET /stress-pattern` | ongoing stress + personal sugar effect |
| `GET /stress-gauge` (health router) | voice + heart rate together |

---

## Try it yourself
1. Record yourself in the app's Voice page 5 times on different days, then call
   `GET /voice-baseline`.
2. Read `tests/test_stress_pattern.py`.
3. Find the line in `routers/bolus.py` that adds stress context. Check it does not
   change `recommended_total_dose_units`.

## Check yourself
1. Why are median and MAD used instead of mean and standard deviation?
2. When does a fast heart rate count as a stress sign?
3. Why are checks with a meal nearby skipped in `stress_pattern`?
4. Name the two weights of 0.35 in the acoustic score.

Next: [Lesson 09: Health, fitness, care plan](09-health-fitness-care.md)
