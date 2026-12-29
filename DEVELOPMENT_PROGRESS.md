# MaintenAI development progress

## Plan
1. Inspect workspace and tools.
2. Create architecture.
3. Build independent frontend routes.
4. Download and validate AI4I; document C-MAPSS acquisition.
5. Train and evaluate classification, calibration, modes and anomalies.
6. Implement authenticated API and persistent database.
7. Connect frontend.
8. Add authenticated WebSocket simulation.
9. Add SHAP and separate C-MAPSS pipeline.
10. Add maintenance and reports.
11. Execute automated checks and fix failures.
12. Complete documentation.

## Phase 1 — inspection
Complete: empty workspace; Python 3.10, Node 26, npm 11, Git and Docker available. No Python application libraries installed. Filesystem writes require approval. No reference screenshot was attached; supplied monochrome specification is the design source.

## Phase 2 — architecture
Created frontend, backend, ml, datasets, models, scripts, docs, screenshots and CI directories. Local SQLite with SQLAlchemy, PostgreSQL-compatible configuration; filesystem model registry. Models never silently fall back to fabricated predictions.

## Resumption and phases 4–6
Dependency installation completed; pip check passed. Original UCI archive downloaded with certifi CA validation after system certificate failure. Training running. Implemented ownership-scoped REST APIs, Argon2 password storage, HttpOnly JWT cookie, origin validation, per-process rate limiting, SQLAlchemy persistence, Alembic schema, simulation WebSocket, reporting, dataset quarantine imports, and separate FD001 training pipeline. Verification pending.

## Phases 3 and 7–10 — implementation
All requested frontend routes written, including dedicated machine detail routes, dark monochrome fixed navigation, responsive layouts, accessible Radix dialogs, shadcn-style button, TanStack tables, charts, CSV uploads/downloads, maintenance, notifications, preferences and report exports. Axios uses HttpOnly cookie sessions through the Vite proxy. WebSocket simulator is labeled and persistent. Five classifiers trained; Random Forest selected by validation PR-AUC (0.8263), final test PR-AUC 0.8413, F1 0.7874, recall 0.7353. OpenMP runtime installed to resolve XGBoost import failure. SHAP explains base model explicitly, not the deployed calibrated ensemble. C-MAPSS acquisition and verification remain in progress. Frontend and API tests pending.

## Phase 11 — first verification
Backend: 23 tests passed. Frontend: 4 component tests, ESLint and production build passed. Desktop end-to-end workflow passed. Mobile exposed overly broad authentication rate limiting (GET /auth/me consumed the login budget); narrowed the strict bucket to login/register/demo POSTs and added a regression test. NASA FD001 successfully downloaded from original NASA resource. Initial official-test MAE 13.6414 cycles, RMSE 18.1826 cycles, R² 0.8086 across 100 engines; grouped validation MAE 10.7729. Updating degradation artifacts and rerunning tests. Docker daemon unavailable (missing socket), confirmed outside sandbox; container runtime checks blocked.

## Final phase status

1. **Workspace inspection — complete.** Existing files preserved after interruption; dependencies inspected and pip consistency verified.
2. **Architecture — complete.** React/TypeScript, FastAPI services, SQLAlchemy entities, Alembic migration, SQLite local configuration and PostgreSQL Compose configuration.
3. **Frontend — complete.** All 14 requested routes plus machine details; monochrome responsive interface; desktop four-KPI row; Inter, Radix, tables, toasts, loading/error/empty states.
4. **Datasets — complete.** Original UCI AI4I and NASA FD001 downloads succeeded; reproducible TLS-verified scripts, hashes, attribution and manual fallbacks documented.
5. **Classification ML — complete.** Five tuned/calibrated comparison algorithms; training-fold preprocessing; held-out validation selection and threshold evaluation; final test, failure modes, Isolation Forest, saved artifacts and metrics.
6. **Backend and database — complete for local core.** Cookie authentication, secure password hashes, ownership-scoped resources, validation, structured errors/logging, request limits, migrations, records persist on disk.
7. **API integration — complete.** Frontend uses actual backend responses and saved evaluations.
8. **Simulation/anomalies — complete.** Start/stop authenticated WebSocket readings; simulation flags, history and configurable anomaly thresholds/alerts.
9. **SHAP and RUL — complete for documented baselines.** Approximate base-classifier SHAP; separate NASA FD001 snapshot regressor, grouped validation, actual-vs-predicted curves, degradation, inference and history. CNC RUL is intentionally unavailable.
10. **Operations and reports — complete for local core.** Task scheduling/priorities/status/history, reminders generated on read, notification preferences/read state, five report types in PDF and CSV.
11. **Verification — complete for available local environment.** 25 backend tests; 4 frontend component tests; 3 full browser workflows on desktop/tablet/mobile; ESLint; TypeScript/Vite production build; npm audit zero vulnerabilities; Compose configuration validation. All passed. Docker/PostgreSQL container runtime and Windows execution remain unverified due environment availability.
12. **Documentation and portfolio preparation — complete.** README with actual results, architecture/workflow Mermaid diagrams, screenshots, platform install/run commands, API guide, model card, dataset terms, MIT code license, CI, Docker configuration and this progress record. No GitHub remote was modified or pushed.

## Delivery boundaries

The core local application is functional and tested. Sensor streams are simulated, AI4I is synthetic, RUL belongs only to the separately trained FD001 turbofan task, and unsupported equipment has no enabled classifier. SHAP is explicitly scoped to the base model. Advanced sequence models, physical hardware, email/push notifications, background scheduling and a production distributed model registry remain future work. Docker daemon is not running; image/container and PostgreSQL runtime validation could not be completed locally. See docs/VALIDATION.md for executed evidence.
