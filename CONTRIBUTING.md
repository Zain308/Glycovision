# Contributing to GlycoVision

Thanks for your interest. GlycoVision is a final year project with an **all rights reserved** licence (see [LICENSE](LICENSE)). Code contributions are by invitation only, but bug reports and ideas are always welcome.

## Ways to help

- **Report a bug:** open an issue with the *Bug report* form.
- **Suggest a feature:** open an issue with the *Feature request* form.
- **Report a security problem:** follow [SECURITY.md](SECURITY.md). Do not open a public issue.

## For invited contributors

### Set up

Follow the [setup guide](docs/guides/setup.md). Never commit `.env` files, keys, patient data, datasets or model weights.

### Branches

`main` is protected. Every change goes through a pull request.

| Prefix | For |
|---|---|
| `feature/` | New features |
| `fix/` | Bug fixes |
| `docs/` | Documentation only |
| `chore/` | Tooling, dependencies, CI |

### Commits

- Short summary in the imperative mood, under 72 characters: `Fix stale reading on the Bolus tab`.
- A body that says *why*, when it isn't obvious.
- Commits must be signed (GitHub shows them as **Verified**).

### Before you open a pull request

```powershell
# Backend
cd glycovision-backend
.\venv\Scripts\python.exe -m pytest tests -q

# App
cd glycovision-app
npx tsc --noEmit
npm test
```

All checks must pass. The CI workflow runs the same commands on every pull request.

### Rules for medical logic

Anything that changes a dose, a forecast or a safety limit needs:

1. a test that shows the old behaviour and the new one,
2. a note in the pull request on why the change is safe,
3. no loosening of a safety limit without a clinical source.

### Code style

- **Python:** type hints, small functions, plain-language error messages for users.
- **TypeScript:** strict types, no `any` in new code, user-facing text in plain words.
- Match the style of the file you are editing.

## Code of conduct

By taking part you agree to follow the [code of conduct](CODE_OF_CONDUCT.md).
