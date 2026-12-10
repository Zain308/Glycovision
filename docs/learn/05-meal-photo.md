# Lesson 05: Meal photo to carbs

**Goal:** follow a food photo from the camera to "Biryani, 1 plate, 78 g carbs",
and understand how the food model was trained.

**Files to open:**
- [routers/meal.py](../../glycovision-backend/routers/meal.py)
- [services/job_manager.py](../../glycovision-backend/services/job_manager.py)
- [services/vision.py](../../glycovision-backend/services/vision.py)
- [services/food_classifier.py](../../glycovision-backend/services/food_classifier.py)
- [services/portions.py](../../glycovision-backend/services/portions.py)
- [ml/food/README.md](../../glycovision-backend/ml/food/README.md)
- [ml/food/train_food_kaggle.py](../../glycovision-backend/ml/food/train_food_kaggle.py)

---

## 1. The whole flow

```
App: take photo
  │ POST /analyze-meal-async (the image file)
  ▼
Server: save image to tmp/, create a "job", start a background thread
  │ answers at once: {"job_id": "...", "status": "pending"}
  ▼
App: every 3 s → GET /analysis-status/{job_id}
  │
Server thread: food model → dish name → nutrition table → job "complete"
  ▼
App: shows the dish, user picks how much (1 plate, 2 pieces...)
  │ POST /log-meal
  ▼
Database: one row in `meals`
```

## 2. Why a "job" and not one simple request?

Running the model can take several seconds (longer on a free server). Phones and
servers cut long requests. So the server answers **at once** with a job ID and
works in the background. The app keeps asking "is it done?". This is called **polling**.

`routers/meal.py`, `analyze_meal_async`:
1. Refuses files that are not `image/...` (400).
2. Saves the file as `tmp/meal_<random>.jpg`.
3. `job_id = create_job(user_id)`.
4. `threading.Thread(target=_run_analysis, args=(job_id, temp_name)).start()`.
5. Returns `{"job_id": ..., "status": "pending"}`.

`_run_analysis` runs `analyze_image(...)`, stores the result (or the error) in the job,
and **always** deletes the temporary image (`finally:`).

`services/job_manager.py` keeps jobs in a Python dict in memory:
- each job: `user_id`, `status` (pending / complete / error), `result`, `error`
- jobs expire after 15 minutes, at most 200 are kept
- `get_job_for_user(job_id, user_id)` only returns a job to the user who made it
- a `threading.Lock` stops two threads from changing the dict at the same time

## 3. The food model: `services/food_classifier.py`

**Model:** `convnext_tiny` (a modern image network) from the `timm` library.
The trained weights are in `models/pakistani_food_model.pth`, and the dish names in
`models/class_names.json` (70 classes, including `not_food`).

**Prediction step by step:**
```python
image = ImageOps.exif_transpose(Image.open(path)).convert("RGB")   # fix phone rotation
tensor = inference_transform(image).unsqueeze(0)                    # 224x224, normalised
logits = self.model(tensor)                                         # one score per dish
probabilities = F.softmax(logits, dim=1)                            # scores → percentages
top_probs, top_indices = torch.topk(probabilities, k=3)             # best 3 guesses
```

- **Resize to 224×224 and Normalize** with ImageNet mean/std: the image must be
  prepared exactly the same way as in training.
- **softmax** turns raw scores into probabilities that add up to 1.
- `torch.inference_mode()` = no training, faster, less memory.
- `model.eval()` switches off training-only layers like dropout.

**Decision rules:**
| Case | Result |
|---|---|
| best guess is `not_food` | "no food" |
| best confidence < **0.55** (`CONFIDENCE_THRESHOLD`) | unsure |
| otherwise | food found |

`@lru_cache() get_food_classifier()` loads the model **once** and reuses it. Loading it
for every photo would be very slow.

## 4. When the model is unsure: `services/vision.py` → `detect_food`

1. Model is sure → use its answer.
2. Model unsure (but did not say `not_food`) and `USE_OLLAMA_FALLBACK` is on → ask a
   local Ollama vision model (`moondream`) "what dish is this, in 1-4 words?".
   This is **off** on the server (no Ollama there).
3. Still unsure → return `{"unsure": True, "suggestions": [top guesses]}`. The app shows
   "Is it one of these?" and the user taps one. Then the app calls
   `GET /dish-nutrition/{food_name}`.
4. Model said `not_food` → no food. A general model is not allowed to overrule that.

## 5. Nutrition: where the carbs come from

`fetch_nutrition(food_name)`:
1. **First:** `services/nutrition_table.json` (88 dishes). Values per 100 g, built by
   `ml/nutrition/build_nutrition_table.py` from the **Indian Nutrient Databank** and
   **USDA FoodData Central**. Every entry lists its source rows, so it can be cited.
   `match` says how close the source is: exact, close or composite.
2. **Else:** the CalorieNinjas web API (needs a key in `.env`).
3. **Else:** `None` = "unknown". **It never makes up numbers**, because these carbs can
   feed the insulin calculation.

## 6. Portions: `services/portions.py`

A photo cannot show how much food there is. So each dish has a typical unit:

```python
"biryani": (PLATE, 250),     # 1 plate ≈ 250 g
"chicken curry": (BOWL, 250),
```

The app asks "how many plates?" and scales: `carbs = per_100g × grams / 100`.
`GET /foods` returns every dish with its portion, for searching without a photo.

## 7. How the food model was trained

Read `ml/food/README.md` first. Short version:

1. **Dataset:** one folder per dish (`food-dataset/biryani/...`), at least 150 photos
   each, plus a `not_food` folder (people, rooms, empty plates). Photos came from your
   own phone, Hugging Face datasets, Openverse, and zip files (scripts in `ml/food/`).
   `clip_filter.py` and `find_near_duplicates.py` clean the data.
2. **Split:** 80% train / 10% validation / 10% test, per photo
   (`prepare_kaggle_upload.py`).
3. **Training** (`train_food_kaggle.py`, run on a free Kaggle GPU):
   ```python
   CFG = dict(arch="convnext_tiny", img_size=224, epochs=12, batch_size=64,
              lr=3e-4, weight_decay=0.05, label_smoothing=0.1, warmup_epochs=1)
   ```
   - starts from **ImageNet** weights (**transfer learning**: the network already knows
     edges, shapes, textures; it only learns your dishes)
   - **augmentation** (training only): random crop, flip, rotation, colour change,
     random erasing. More variety → better on new photos.
   - **WeightedRandomSampler**: dishes with fewer photos are picked more often
   - **AdamW** optimizer + cosine learning-rate schedule; the pre-trained body learns
     slower (`lr × 0.3`) than the new head
   - **label smoothing 0.1**: the model is not pushed to be 100% sure, which makes its
     confidence more honest (important because we use the 0.55 threshold)
4. Output: `pakistani_food_model.pth` + `class_names.json` → copied to `models/`.

Your project notes say the current model knows **70 dishes with about 90% test accuracy**.

---

## Try it yourself
1. In `/docs`, call `POST /analyze-meal-async` with a food photo. Copy the `job_id`.
2. Call `GET /analysis-status/{job_id}` until `status` is `complete`. Read `ai_found`.
3. Open `nutrition_table.json` and find `biryani`. Which sources does it use?

## Check yourself
1. Why does the server use a background job for photos?
2. What happens when the top guess has 40% confidence?
3. Why must the image be resized and normalised the same way as in training?
4. What does the backend do when no source knows a dish's nutrition?

Next: [Lesson 06: Insulin math](06-insulin-math.md)
