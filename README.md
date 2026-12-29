# MaintenAI

**Industrial machine monitoring, evaluated machine learning, and maintenance operations in one working application.**

MaintenAI is a full-stack engineering portfolio project with a React/TypeScript dashboard, FastAPI services, persistent SQL storage, trained failure classification and anomaly models, and an independent NASA engine RUL model. It helps an engineer inspect operating conditions and organize maintenance decisions. It is an educational system, not a validated industrial safety controller.

![MaintenAI desktop dashboard](screenshots/dashboard-desktop.png)

<details><summary>Mobile dashboard</summary>

![Mobile dashboard](screenshots/dashboard-mobile.png)

</details>

## Problem and scope

Unexpected equipment failures interrupt production and make inspection planning difficult. MaintenAI combines operating-point risk assessment, anomaly detection, interpretable model behavior, and a maintenance registry. Its initial CNC-themed classifier uses **synthetic UCI AI4I data**; this does not establish performance on actual CNC installations or a future failure horizon. Motors, pumps, compressors, conveyors, and aircraft engines can be registered, but the CNC failure endpoint refuses unsupported equipment types. Aircraft RUL is a separate FD001 task with separate inputs, artifacts, evaluation, and history.

## Features and routes

| Route | Working functionality |
| --- | --- |
| `/login` | Account registration, Argon2 password hashing, login/logout, isolated demo workspace |
| `/dashboard` | Four desktop KPIs, date filters, health trend, risk distribution, alerts, maintenance, fleet table |
| `/machines` and `/machines/:id` | Create/edit/archive, confirmation, search/sort/filter, model availability, persistent sensor and assessment history |
| `/prediction` | Six validated inputs, Kelvin/Celsius conversion, saved single predictions, CSV batch inference and result export |
| `/monitoring` | Authenticated WebSocket simulator, start/stop, configurable interval, four sensor charts, persisted simulation flag |
| `/anomalies` | Isolation Forest decision scores, threshold, machine/date filters and anomalous sensor history |
| `/rul` | Separate NASA FD001 model, actual vs predicted RUL, degradation trajectory, genuine metrics, inference and history |
| `/explainability` | Approximate SHAP global importance, per-sample signed contributions, summary distribution, individual explanations |
| `/models` | Five algorithms, real validation metrics, selected-model final test metrics, reports, ROC/PR curves, confusion matrix, timing |
| `/datasets` | Original preview, schema, missing/duplicate analysis, class/mode distributions, statistics, import validation and export |
| `/maintenance` | Scheduling, priority, due dates, status updates, overdue/completed history, inspection recommendations |
| `/notifications` | Failure/anomaly signals and due-maintenance reminders, filtering and read state |
| `/reports` | PDF and CSV machine-health, prediction, maintenance, model-performance and dataset reports |
| `/settings` | Profile name, dark/light appearance, notification preference, simulation interval and alert thresholds |

The interface uses a black-and-white palette, Inter (bundled locally), fixed collapsible navigation, Radix dialog accessibility, shadcn-style components, TanStack Table, Recharts, and subtle Framer Motion transitions. All routes are independent views.

## Architecture

```mermaid
flowchart LR
    U[Engineer] --> UI[React + TypeScript + Vite]
    UI -->|REST / cookie session| API[FastAPI]
    UI <-->|Authenticated WebSocket| SIM[Sensor simulator]
    SIM --> API
    API --> DB[(SQLite / PostgreSQL)]
    API --> REG[Versioned local model artifacts]
    API --> PDF[PDF + CSV reports]
    REG --> C[AI4I calibrated classifier]
    REG --> A[Isolation Forest]
    REG --> R[Independent FD001 RUL regressor]
    REG --> X[SHAP base-classifier explanations]
```

```mermaid
flowchart TD
    D[Original dataset downloads + hashes] --> V[Schema / missing / duplicate checks]
    V --> S[AI4I stratified 60 / 20 / 20 split]
    S --> CV[Training-fold preprocessing + 3-fold CV tuning]
    CV --> CAL[Training-fold sigmoid calibration]
    CAL --> SELECT[Validation PR-AUC selection + F1 threshold]
    SELECT --> TEST[Untouched final test evaluation]
    TEST --> SAVE[Serialized models + evaluation JSON]
    N[NASA FD001 run-to-failure files] --> G[Group split by engine + grouped CV]
    G --> RF[RUL random forest baseline]
    RF --> OFF[Official independent test engines]
    OFF --> SAVE
```

## Technology

React 19, TypeScript, Vite, Tailwind, shadcn-style UI primitives, Radix, React Router, TanStack Table, Axios, Recharts, Lucide, Framer Motion; Python, FastAPI, Pydantic, SQLAlchemy, Alembic, Uvicorn; Pandas, NumPy, scikit-learn, XGBoost, SHAP, Joblib; SQLite/PostgreSQL; Pytest, Vitest/Testing Library, Playwright, ESLint, Docker Compose, GitHub Actions. Imbalanced-learn is available; this pipeline uses class weighting rather than resampling. PyTorch is not needed for the implemented baseline.

## Actual model evaluation

Generated by `python -m ml.training.train`, seed 42. Training: 6,000 records; validation: 2,000; final test: 2,000. No IDs or target labels are input features. Engineered inputs add temperature difference and mechanical power. Imputation, scaling, one-hot encoding, calibration and class weighting operate within training folds. Hyperparameters are tuned with 3-fold training CV. Model selection uses validation average precision (reported as PR-AUC); thresholds maximize validation F1. Test data are never used for selection or threshold tuning.

### Validation comparison

| Model | Accuracy | Precision | Recall | F1 | ROC-AUC | PR-AUC (average precision) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Logistic Regression | 0.9640 | 0.4706 | 0.4706 | 0.4706 | 0.9116 | 0.4554 |
| Decision Tree | 0.9790 | 0.7407 | 0.5882 | 0.6557 | 0.9260 | 0.6963 |
| Random Forest | 0.9880 | 0.8929 | 0.7353 | 0.8065 | 0.9720 | 0.8263 |
| XGBoost | 0.9865 | 0.8475 | 0.7353 | 0.7874 | 0.9821 | 0.8217 |
| Support Vector Machine | 0.9700 | 0.5417 | 0.7647 | 0.6341 | 0.9612 | 0.6741 |

### Selected Random Forest: untouched final test

| Metric | Measured value |
| --- | ---: |
| Accuracy | 0.9865 |
| Precision | 0.8475 |
| Recall | 0.7353 |
| F1 | 0.7874 |
| ROC-AUC | 0.9594 |
| PR-AUC / average precision | 0.8413 |
| Brier score | 0.0109 |

Decision threshold: **0.34**. Confusion matrix `[[TN, FP], [FN, TP]]`: `[[1923, 9], [18, 50]]`. Validation comparisons, calibration evidence, failure-mode evaluations, curves, training times, and inference times are saved in [models/evaluation.json](models/evaluation.json). Timings depend on hardware. Model version: `ai4i-dc6630cd-v1`.

A multioutput random forest allows overlapping TWF/HDF/PWF/OSF labels. RNF is intentionally excluded: random failures cannot reliably be predicted from the supplied features. Rare modes, especially TWF, are difficult; review their separate measured recall before interpreting flags. Mode scores are uncalibrated indicators.

### Independent NASA FD001 RUL baseline

| Metric | Measured value |
| --- | ---: |
| Test MAE | 13.6414 cycles |
| Test RMSE | 18.1826 cycles |
| Test R² | 0.8086 |
| Grouped holdout validation MAE | 10.7729 cycles |
| Official test engines | 100 |

GroupShuffleSplit holds out engine units; tuning uses GroupKFold on the training units. After validation, the model is refitted on all official training engines and evaluated on the separate official test files. Numeric engine IDs restart in the test file and do not denote the same physical units. No unit ID enters the model. Training RUL is capped at 125 cycles; official test labels are uncapped. This is a snapshot random-forest baseline, not a sequence neural network. See [models/rul_evaluation.json](models/rul_evaluation.json).

## Install and run on macOS

Use Python 3.10 or 3.11 and Node.js 22.12+ (Node 26 was tested). Start from the `MaintenAI` directory. XGBoost on macOS needs OpenMP:

```bash
brew install libomp
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r backend/requirements.txt
python scripts/setup_env.py
python scripts/download_data.py
python -m ml.training.train
python scripts/download_cmapss.py
python -m ml.rul.train
npm --prefix frontend ci
```

The saved models already exist in this local delivery, so downloads and training can be skipped for a local demonstration. Generated model binaries and datasets are intentionally gitignored; a fresh GitHub clone must download/train them. Download failures include manual acquisition instructions in [datasets/README.md](datasets/README.md).

Terminal 1, from the project root:

```bash
source .venv/bin/activate
python -m uvicorn backend.app.main:app --reload --host 127.0.0.1 --port 8000
```

Terminal 2, from the project root:

```bash
npm --prefix frontend run dev
```

Open **http://localhost:5173** and choose **Enter demo workspace**, or register an account. Each demo login creates a separate tenant and example equipment/tasks; it does not invent assessments or physical readings. Swagger: **http://127.0.0.1:8000/docs**. Health: **http://127.0.0.1:8000/api/health**.

## Install and run on Windows (PowerShell)

Install Python 3.11, Node 22.12+ and, if XGBoost requests it, Microsoft's Visual C++ runtime. From the project root:

```powershell
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r backend/requirements.txt
python scripts/setup_env.py
python scripts/download_data.py
python -m ml.training.train
python scripts/download_cmapss.py
python -m ml.rul.train
npm --prefix frontend ci
python -m uvicorn backend.app.main:app --reload --host 127.0.0.1 --port 8000
```

In a second PowerShell window in the project root:

```powershell
npm --prefix frontend run dev
```

If activation is restricted, use `.\.venv\Scripts\python.exe` instead of `python`; activation is not required. The Windows instructions and cross-platform scripts are supplied, but Windows execution was not available in this macOS session.

## Database and configuration

`python scripts/setup_env.py` generates local secrets and will not overwrite an existing `.env`. The local SQLite database is created automatically. Alembic applies the initial migration on application startup. Data persist across restarts; archiving preserves history. Change `DATABASE_URL` to `postgresql+psycopg://USER:PASSWORD@HOST:5432/maintenai` for PostgreSQL. No frontend secret is needed.

Settings are loaded from `.env`; see [.env.example](.env.example). For HTTPS deployments set `COOKIE_SECURE=true`, disable demo access with `DEMO_ENABLED=false`, and configure your exact origins. The development server proxies REST and WebSocket traffic to the backend, preserving HttpOnly cookies. Local generated `.session-secret` is gitignored if `.env` is absent. Restart the API after retraining because model artifacts are cached.

## Docker and production build

```bash
python scripts/setup_env.py
docker compose up --build
```

Visit http://localhost:8080. Compose uses PostgreSQL with a persistent volume, a Python API container, and an Nginx frontend that supports React Router fallback and WebSockets. Train artifacts locally first, or execute the documented training scripts in an environment with the dependencies installed; model and dataset directories are mounted into the backend. The local database is not uploaded anywhere.

Docker configuration is supplied; **container execution was not verified because the Docker daemon is not running on the delivery host**. The React production build was actually executed successfully. For a frontend-only build: `npm --prefix frontend run build`. The standalone Vite preview does not proxy the API; use the Nginx configuration or development proxy for the connected application.

## Testing

```bash
python -m pytest -q
npm --prefix frontend run lint
npm --prefix frontend test
npm --prefix frontend run build
cd frontend
npx playwright install chromium
npm run test:e2e
```

Backend tests use an isolated temporary SQLite database. Executed local checks: **25 backend tests, 4 component tests, and 3 desktop/tablet/mobile browser workflows passed**, along with ESLint, the production build and Compose configuration validation. Browser tests start the API and frontend and create isolated demo users. They exercise actual predictions, individual SHAP explanations, task creation, simulated WebSocket readings, RUL inference, independent routes, and desktop/mobile overflow checks; screenshots are saved under `screenshots/`. Test results and limitations are recorded in [docs/VALIDATION.md](docs/VALIDATION.md). CI runs downloads, training, backend tests, lint, component tests, build and Chromium workflows. Network failure in CI is a visible failure, never replaced with made-up training data.

## API example

Use Swagger for interactive examples. First create a session and register a machine. With Python and `httpx`:

```python
import httpx
with httpx.Client(base_url="http://127.0.0.1:8000") as client:
    client.post("/api/auth/register", json={
        "email": "engineer@example.com", "name": "Engineer",
        "password": "choose-a-unique-password"
    }).raise_for_status()
    machine = client.post("/api/machines", json={
        "name": "CNC Mill", "machine_type": "cnc", "location": "Lab"
    }).json()
    result = client.post("/api/predictions", json={
        "machine_id": machine["id"], "quality": "M",
        "air_temperature": 300, "process_temperature": 310,
        "rotational_speed": 1500, "torque": 40, "tool_wear": 100
    })
    result.raise_for_status()
    print(result.json())
```

Batch CSV uses exactly: `machine_id,quality,air_temperature,process_temperature,rotational_speed,torque,tool_wear`. Limit: 500 rows / 2 MB. Inputs use Kelvin, rpm, Nm and minutes. Input IDs and other target columns are rejected. CSV exports neutralize spreadsheet formula prefixes. Dataset imports are stored separately and never trigger silent model replacement. See [docs/API.md](docs/API.md).

## Dataset sources and licensing

- **AI4I 2020 Predictive Maintenance Dataset** (2020), UCI Machine Learning Repository, DOI [10.24432/C5HS5C](https://doi.org/10.24432/C5HS5C). Original source: [UCI dataset 601](https://archive.ics.uci.edu/dataset/601/ai4i+2020+predictive+maintenance+dataset). **CC BY 4.0**. Synthetic industrial operating points.
- **NASA C-MAPSS FD001**, NASA Prognostics Center of Excellence. [Official dataset page](https://data.nasa.gov/dataset/cmapss-jet-engine-simulated-data), [published archive](https://data.nasa.gov/docs/legacy/CMAPSSData.zip). A. Saxena, K. Goebel, D. Simon and N. Eklund, *Damage Propagation Modeling for Aircraft Engine Run-to-Failure Simulation*, PHM 2008. The NASA portal does not specify a license; review NASA distribution terms before redistribution. Aircraft-engine degradation is simulated by C-MAPSS, independently of the local sensor simulator.

Dataset hashes are saved with evaluations. This code is [MIT licensed](LICENSE); that license does not replace dataset terms. No large dataset or secret is tracked by default.

## Known limitations and next steps

- No physical sensor hardware is integrated. WebSocket readings are explicitly simulated and stop when disconnected; streams are capped at 1,800 readings per connection.
- AI4I's class imbalance and synthetic generation rules limit generalization. Stratified random evaluation can benefit from nearby operating points in this correlated synthetic dataset; it is not a temporal deployment study. A future time-aware/site-held-out study is needed before industrial use.
- Calibrated probabilities have held-out Brier evidence only for AI4I; they are not verified real-machine failure probabilities. No future time horizon or CNC RUL is inferred.
- Approximate permutation SHAP uses a small training background and held-out explanation sample. It explains the uncalibrated base classifier, with an explicit notice, rather than claiming its contributions sum to the deployed calibrated-ensemble probability. Attributions are not causal explanations.
- Inspection actions are general suggestions, not validated maintenance procedures. Overdue reminders are created when maintenance/dashboard is read; there is no background scheduler, email/SMS delivery or push service.
- The single-process request limiter is suitable for local portfolio use. Multiworker deployment needs a shared store and reverse-proxy policy. Add token revocation, password reset, email verification, roles, monitoring and deployment-specific hardening before wider use.
- Lists cap recent readings/history for responsiveness. Dataset imports validate and quarantine CSVs; reviewed retraining and promotion remain explicit CLI steps. Model registry is filesystem-based with database metadata, not MLflow.
- The FD001 RUL baseline accepts a snapshot, not a sequence; estimates are biased above the 125-cycle training cap. FD002–FD004, LSTM/GRU models, uncertainty intervals and real hardware integration are future improvements.
- Local Apple Accelerate/NumPy emitted floating-point runtime warnings during some comparison-model calibration operations. Saved output probabilities are checked for finiteness; final selected model and inference checks passed. Reproduce on CI/Linux before comparing timings across platforms.

See [DEVELOPMENT_PROGRESS.md](DEVELOPMENT_PROGRESS.md) for implementation history and [docs/MODEL_CARD.md](docs/MODEL_CARD.md) for intended use and model boundaries.
