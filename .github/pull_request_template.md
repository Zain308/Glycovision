## What this changes

<!-- One or two sentences. Link the issue: "Fixes #12". -->

## Why

## How it was tested

- [ ] Backend: `python -m pytest tests -q`
- [ ] App: `npx tsc --noEmit` and `npm test`
- [ ] Tried on a phone (say which)

## Medical safety

- [ ] This does **not** change doses, forecasts or safety limits
- [ ] It does, and I added a test for the old and new behaviour and explained why it is safe below

## Checklist

- [ ] No `.env`, keys, tokens, patient data, datasets or model weights in the diff
- [ ] User-facing text is in plain words
- [ ] CHANGELOG.md updated under "Unreleased"
