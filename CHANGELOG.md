# Changelog

All notable changes to GlycoVision. Versions are the Android app's version; the server is released alongside it.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added
- Project documentation: README, setup, database, sign-in email, deployment and testing guides.
- Continuous integration: backend tests, app type check and app tests on every push and pull request.
- Licence, security policy, contributing guide, code of conduct, issue and pull request templates, citation file.

### Changed
- Tests that need the trained models now skip cleanly when the model files are absent.

## [1.3.4] - 2026-12-06

### Added
- Delete account from Profile: removes every record and the login, with a data download first.
- `setup_auth_emails.py`: one script that switches Supabase sign-in emails to 6-digit codes and sets up Gmail sending.

### Fixed
- Password reset now ends on the login page instead of opening the app.
- "Error sending confirmation email" explained in plain words.

## [1.3.2] - 2026-12-05

### Added
- Height in feet and inches (or cm).
- Calendar for the date of birth.

### Changed
- Sign-in uses email codes instead of links; a duplicate sign-up says "This email already has an account".
- Stronger password rule: at least 8 characters with a letter and a number.

## [1.3.0] - 2026-12-03

### Added
- Profile setup screen for first sign-in.
- "Your email is confirmed" page on the server.

### Fixed
- Plain-language error pop-ups across the app.
- Keyboard covering input fields.

## [1.2.2] - 2026-12-02

### Fixed
- Crash on launch.

### Changed
- Voice check opens as its own page.

## [1.2.0] - 2026-11-27

### Added
- Connected care plan: forecast, then insulin, then activity.
- Forecast v2: physiology curves with quantile gradient boosting, low / likely / high bands.
- Dose safety simulator.
- Fitness tab with Health Connect: steps, heart rate, sleep, Heart Points.
- Medicines, reminders and a doctor's report.
- Offline mode: entries saved on the phone and uploaded exactly once.

## [1.0.0] - 2026-11-15

### Added
- Food model v2: 70 South Asian dishes, sourced nutrition (INDB and USDA), food library, top-3 dish choice.
- Notifications, low-sugar help and an offline banner.
- Safety limits on every input, rate limiting and job cleanup on the server.
- Deployment to Hugging Face Spaces and EAS Build.

## [0.1.0] - 2026-11-11

### Added
- First version of the app and the server: meal photo, bolus estimate, blood sugar log, spike risk and voice check.

[Unreleased]: https://github.com/Zain308/Glycovision/compare/v1.3.4...HEAD
[1.3.4]: https://github.com/Zain308/Glycovision/compare/v1.3.2...v1.3.4
[1.3.2]: https://github.com/Zain308/Glycovision/compare/v1.3.0...v1.3.2
[1.3.0]: https://github.com/Zain308/Glycovision/compare/v1.2.2...v1.3.0
[1.2.2]: https://github.com/Zain308/Glycovision/compare/v1.2.0...v1.2.2
[1.2.0]: https://github.com/Zain308/Glycovision/compare/v1.0.0...v1.2.0
[1.0.0]: https://github.com/Zain308/Glycovision/compare/v0.1.0...v1.0.0
[0.1.0]: https://github.com/Zain308/Glycovision/releases/tag/v0.1.0
