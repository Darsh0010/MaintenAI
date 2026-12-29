# Executed validation

Validated locally on macOS ARM64 with Python 3.10.0, Node.js 26.13.1 and npm 11.20.0 on 2026-12-28. These are executed results, not a claim that remote CI or other platforms have run.

| Check | Result |
| --- | --- |
| Python dependency install | Completed; missing macOS libomp fixed with Homebrew |
| Python dependency consistency (`pip check`) | Passed at installation; final recheck recorded below |
| UCI AI4I download | Original archive downloaded successfully with certifi TLS verification; 10,000 records |
| NASA FD001 download | Original NASA archive downloaded; three FD001 files hashed |
| Classification training | Five algorithms trained, CV/tuning/calibration/threshold evaluation completed; saved classifier and actual evaluation JSON |
| RUL training | Grouped engine validation and official test evaluation completed; saved model and degradation evidence |
| Backend Pytest | **25 passed** (latest full run: 4.86 seconds) |
| Frontend component tests | **4 passed** |
| Frontend ESLint | Passed |
| Frontend production build | Passed (TypeScript + Vite) |
| Playwright desktop | Passed |
| Playwright tablet (820 × 1180) | Passed |
| Playwright mobile (iPhone 13 viewport, Chromium) | Passed |
| Final browser workflow run | **3 passed in 21.9 seconds** |
| npm vulnerability audit | Zero vulnerabilities after test-tool dependency updates |
| Docker Compose configuration (`docker compose config --quiet`) | Passed |
| Docker image builds / container runtime | **Not run: Docker daemon unavailable; missing local socket confirmed outside sandbox** |
| PostgreSQL runtime integration | Configuration supplied; **not executed locally**, same Docker blocker |
| Windows execution | Instructions and cross-platform browser configuration supplied; **not executed on Windows** |
| Remote GitHub Actions | Workflow supplied; **not executed remotely**; nothing pushed |

## Coverage

Backend tests cover authentication and HttpOnly cookies, Argon2 storage, bad passwords, tenant isolation, isolated demo accounts, machine CRUD/archiving, persistence through a recreated application lifecycle, single/batch inference and history, forbidden target/ID inputs, invalid numerical ranges/temperature ordering, unsupported equipment rejection, all ten PDF/CSV report combinations, maintenance state and overdue reminders, notification read state, preferences, origin validation, dataset validation/export, SHAP individual explanation, a real authenticated WebSocket exchange, simulated-reading persistence, login-rate-limit regression, RUL inference/history and no-fabrication behavior when a model is absent. Preprocessing tests check feature engineering, excluded columns, non-overlapping saved split indices, finite transformed data/probabilities, normalized probabilities and deterministic inference.

Frontend component tests check textual condition status, table search, retryable error state and an accessible Radix dialog. Browser workflows sign into isolated demo workspaces, run genuine prediction and SHAP requests, schedule maintenance, start/stop a real WebSocket simulation, navigate every requested view, assert no document horizontal overflow, download a PDF report, load an official NASA sensor snapshot, run RUL inference, and capture screenshots. Mobile navigation is exercised by opening the sidebar and following a route. Browser page errors fail the workflow.

## Issues found and resolved

1. Local Python did not trust the dataset download chain: switched to a trusted certifi CA context; TLS verification remains enabled.
2. XGBoost import failed: installed macOS libomp.
3. Frontend type mismatch and malformed bundle config: corrected; production build passes with vendor chunks.
4. Older test-tool dependencies had npm advisories: upgraded Vitest/jsdom; audit reports zero vulnerabilities.
5. Mobile browser test found session GETs consumed the login rate budget: limit now applies to login/register/demo POSTs only; regression test passes.
6. RUL sample loader allowed submission before asynchronous data populated: controlled inputs and a loading state now prevent the race; desktop/tablet/mobile RUL workflows pass.
7. SQLite timestamps lacked timezone in API serialization: explicitly serialize UTC-aware timestamps.

Apple Accelerate emitted some floating-point warnings during comparison-model calibration. All saved inference probabilities checked by the pipeline/tests were finite. Selected Random Forest results are unchanged across reruns. This warning and dataset/attribution boundaries are disclosed in README and MODEL_CARD; no results were fabricated or warnings silently converted to passing metrics.

Screenshots: `screenshots/dashboard-desktop.png`, `dashboard-tablet.png`, `dashboard-mobile.png`. They contain demonstration account records, real model assessments on manually supplied/simulated inputs, and explicitly described synthetic-domain indices. They do not depict physical sensor measurements.
