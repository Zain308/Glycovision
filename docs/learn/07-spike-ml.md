# Lesson 07: Spike prediction and forecast (the ML part)

**Goal:** understand where the sugar-prediction models come from (dataset → features →
labels → training → testing) and how the server uses them live.

**Files to open:**
- [ml/preprocessing.py](../../glycovision-backend/ml/preprocessing.py)
- [ml/feature_engineering.py](../../glycovision-backend/ml/feature_engineering.py) (around line 455, the labels)
- [ml/train_app_model.py](../../glycovision-backend/ml/train_app_model.py)
- [ml/nested_evaluation_app.py](../../glycovision-backend/ml/nested_evaluation_app.py)
- [ml/train_forecast.py](../../glycovision-backend/ml/train_forecast.py) (read the top comment)
- [services/app_spike_predictor.py](../../glycovision-backend/services/app_spike_predictor.py)
- [services/glucose_forecast.py](../../glycovision-backend/services/glucose_forecast.py)
- `models/spike_prediction/*_metadata.json` and `models/forecast/forecast_metadata.json`

---

## 1. Two kinds of model

| | Spike classifier (older) | Forecast (newer, v2) |
|---|---|---|
| Question | "Will sugar spike in the next 60 min? yes/no" | "Where will sugar be in 15/30/45/60 min, and how sure are we?" |
| Type | **classification** | **regression** with a range |
| Algorithm | Random Forest | Gradient boosting (quantile) |
| Used by | `GET /spike-risk`, `/spike-intervention` | `GET /care-plan` (lesson 09) |

## 2. The dataset: HUPA-UCM

A public dataset of **25 people with Type 1 diabetes**. For each person, every 5 minutes:
glucose (from a CGM sensor), carbs eaten, bolus insulin, basal insulin, heart rate,
steps, calories (from a watch). It is **not** in git (too big).

**Step 1: `ml/preprocessing.py`** reads the raw files from `datasets/raw/hupa_ucm/`,
checks the columns, cleans them and writes one file:
`datasets/processed/hupa_ucm_clean.csv`.

## 3. Features and labels: `ml/feature_engineering.py`

For every moment "now" in the data, build one **sample** (one row):

**Features (inputs), example from the app model (24 features):**
| Feature | Meaning |
|---|---|
| `glucose_t_minus_60` ... `glucose_t_minus_5` | sugar 60, 55, ... 5 minutes ago |
| `current_bg` | sugar now |
| `bg_change_15m/30m/60m` | how much it moved |
| `bg_mean/std/min/max_60m` | statistics of the last hour |
| `carbs_60m`, `bolus_60m` | food and insulin in the last hour |
| `hour_sin`, `hour_cos` | time of day as a circle (23:00 is close to 00:00) |

`is_continuous_window` skips moments where the sensor had gaps.

**Label (the answer the model must learn):**
```python
bg_rise_60m = future_peak_60 - current_bg
spike_label = int(bg_rise_60m >= 40)                       # rises 40+ mg/dL
hyperglycemia_crossing = int(current_bg < 180 and future_peak_60 >= 180)
spike_risk_label = int(spike_label == 1 or hyperglycemia_crossing == 1)
```
So "spike risk" = in the next hour, sugar rises by 40+ **or** crosses above 180.
About 15% of samples are positive. Total: **308,792 samples**.

## 4. Training: Random Forest

`ml/train_app_model.py`:
```python
RandomForestClassifier(n_estimators=300, max_depth=18,
                       min_samples_split=10, min_samples_leaf=5,
                       class_weight="balanced", ...)
```
- **Random Forest** = 300 decision trees, each trained on a random part of the data.
  They vote. `predict_proba` = the share of trees saying "spike".
- `class_weight="balanced"`: spikes are rare (15%), so mistakes on spikes count more.
- `max_depth`, `min_samples_leaf`: stop trees from memorising (overfitting).

The model is saved with **joblib** as a `.joblib` file, plus a `_metadata.json`
(feature list, threshold, scores, limitations).

## 5. Honest testing: patient-level nested evaluation

**The trap:** if rows from the same patient are in both training and test, the model
"knows" that patient and the score looks too good.

**The fix:** `GroupKFold` with groups = patient. Each test fold contains patients the
model **never saw**. That is what "a new user installs the app" looks like.

**Nested** = an inner loop chooses the **decision threshold** using training patients
only; the outer loop scores on unseen patients. So even the threshold is never tuned
on test data.

**Results (app model, from its metadata):**
| Metric | Value | In words |
|---|---|---|
| ROC-AUC | 0.80 | good at ranking risky vs safe moments |
| Recall | 0.83 | catches 83% of real spikes |
| Precision | 0.28 | only 28% of warnings are real spikes (many false alarms) |
| Threshold | 0.28 | probability ≥ 0.28 → "elevated" |

The low threshold is a choice: **missing** a spike is worse than a false alarm. Say this
clearly in your thesis; the metadata also lists the limitations.

## 6. Three spike models

| File | Features | When used |
|---|---|---|
| `glycovision_spike_final` | 28 (also basal, heart rate, steps, calories) | `POST /predict-spike` (manual, research) |
| `glycovision_spike_app_final` | 24 | **dense** mode: user has a CGM (a reading about every 5 min for the last hour) |
| `glycovision_spike_sparse_final` | 11 (now, 15, 30, 60 min ago + changes) | **sparse** mode: user types finger-prick readings |

The training scripts: `train.py`, `train_xgboost.py` (an XGBoost comparison),
`cross_validate.py`, `nested_evaluation*.py`, `finalize_*.py`,
`train_app_model.py`, `train_sparse_app_model.py`.

## 7. Using it live: `services/app_spike_predictor.py`

`GET /spike-risk` → `predict_user_spike_risk(user_id)`:
1. Latest reading. None → `not_ready`. Older than **10 minutes** → `stale`.
2. Try to build **dense** features from the user's `bg_readings`; if there are not
   enough readings, try **sparse**.
3. Add `carbs_60m`, `bolus_60m` from `meals` and `bolus_logs`, and the local hour.
4. Put the features in the exact order of `feature_columns` (the model needs the same
   order as in training). Carbs are divided by 10 because the dataset stored carbs in
   "servings" of 10 g.
5. `probability = model.predict_proba(X)[0][1]`
6. Level: below 0.14 → `low`; below threshold → `moderate`; else → `elevated`.

`GET /spike-intervention` turns the risk into a next step, and adds stress advice if a
recent voice check showed stress.

## 8. The forecast v2: `ml/train_forecast.py` + `services/glucose_forecast.py`

Read the top comment of `train_forecast.py`; it explains the design well.

**The forecast is a sum of effects** (like the Loop system):
```
change = food effect + insulin effect   (textbook curves × 0.2, EFFECT_SHARE)
       + AI model                       (trend, time of day, heart rate, steps)
       + stress effect                  (only if this patient's own data shows one)
```

**Why not give carbs to the AI model directly?** Version 1 did. Patients inject more
for big meals, so the model learned "90 g of carbs → almost no rise". Wrong for a user
who eats without insulin. So food and insulin come from curves, and the AI only learns
what they do **not** explain. `EFFECT_SHARE = 0.2` was chosen by testing on held-out
patients.

**The AI part:** `HistGradientBoostingRegressor(loss="quantile")`. For each horizon
(15, 30, 45, 60 min) it trains 3 models: the **10th, 50th and 90th percentile**. So you
get a low, middle and high value → the **range** drawn on the chart.

**Features:** `current_bg`, `delta_5` ... `delta_60` (changes), `hr_15m`, `hr_60m`,
`steps_15m`, `steps_60m`, `hour_sin`, `hour_cos`.

**Missing inputs:** a user may have one finger-prick or a full CGM, with or without a
watch. Training uses copies of each sample with inputs randomly hidden, so one model
works in all cases. Scores are reported per "situation" (`cgm_watch`, `cgm`,
`fingerstick_3`, `single`...). Wider ranges when less is known (`band_margins`).

**Result example (CGM + watch, 30 minutes ahead):** average error **12.4 mg/dL**, versus
**17.0** for "assume no change". The range catches the real value about 81% of the time.

Spike and low chances are read from the **same** predicted line and range, so the
numbers on screen never disagree with the chart.

---

## Try it yourself
1. Open `models/spike_prediction/glycovision_spike_app_final_metadata.json` and read
   `limitations`.
2. Open `feature_importance.csv`. Which feature matters most?
3. Call `GET /spike-risk` after logging two readings 15 minutes apart. Which
   `prediction_mode` did you get?

## Check yourself
1. Write the rule for `spike_risk_label`.
2. Why group the folds by patient?
3. Why is precision low, and why is that accepted?
4. Why does the forecast use curves for food and insulin instead of the AI?
5. What do the 10th / 50th / 90th quantile models give you?

Next: [Lesson 08: Voice and stress](08-voice-stress.md)
