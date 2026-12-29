from contextlib import asynccontextmanager
from datetime import datetime, timezone, date, timedelta
from collections import defaultdict, deque
import asyncio, csv, io, json, logging, random, secrets, time
from pathlib import Path
import numpy as np
import pandas as pd
from fastapi import (
    FastAPI,
    Depends,
    HTTPException,
    Request,
    Response,
    UploadFile,
    File,
    WebSocket,
    WebSocketDisconnect,
    Query,
)
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, StreamingResponse
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select, func
from sqlalchemy.orm import Session
from starlette.exceptions import HTTPException as StarletteHTTPException
from backend.app.core.config import ROOT, settings
from backend.app.core.database import engine, SessionLocal, get_db
from backend.app.core.security import passwords, token_for, decode, current_user
from backend.app.models.entities import (
    User,
    Machine,
    Prediction,
    SensorReading,
    Anomaly,
    MaintenanceTask,
    Notification,
    AuditLog,
    ModelMetadata,
    RULPrediction,
)
from backend.app.schemas.inputs import (
    Credentials,
    Register,
    MachineInput,
    PredictInput,
    Sensors,
    TaskInput,
    TaskUpdate,
    Preferences,
    RULInput,
)
from backend.app.services.inference import infer, bundle, metrics, explain
from ml.preprocessing.features import validate_dataset

logger = logging.getLogger("maintenai")
logging.basicConfig(level=logging.INFO, format="%(message)s")


def row(obj):
    result = {}
    for col in obj.__table__.columns:
        value = getattr(obj, col.name)
        if isinstance(value, datetime):
            if value.tzinfo is None:
                value = value.replace(tzinfo=timezone.utc)
            value = value.isoformat()
        result[col.name] = value
    return result


def public_user(user):
    return dict(
        id=user.id, email=user.email, name=user.name, preferences=user.preferences
    )


def owned(db, user, machine_id, allow_archived=False):
    m = db.get(Machine, machine_id)
    if not m or m.owner_id != user.id or (m.archived and not allow_archived):
        raise HTTPException(404, "Machine not found")
    return m


def audit(db, user, action, details=None):
    db.add(AuditLog(user_id=user.id, action=action, details=details or {}))


def notify(db, user, machine_id, kind, message):
    if user.preferences.get("notifications", True):
        db.add(
            Notification(
                owner_id=user.id, machine_id=machine_id, kind=kind, message=message
            )
        )


def migrate():
    from alembic.config import Config
    from alembic import command

    config = Config(str(ROOT / "backend/alembic.ini"))
    config.set_main_option("script_location", str(ROOT / "backend/migrations"))
    command.upgrade(config, "head")


@asynccontextmanager
async def lifespan(app):
    migrate()
    with SessionLocal() as db:
        report = metrics()
        if report.get("version") and not db.scalar(
            select(ModelMetadata).where(ModelMetadata.version == report["version"])
        ):
            db.add(ModelMetadata(version=report["version"], metrics=report))
            db.commit()
    yield


app = FastAPI(title="MaintenAI API", version="1.0.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    allow_headers=["Content-Type"],
)
requests = defaultdict(deque)


@app.middleware("http")
async def guard(request, call_next):
    start = time.perf_counter()
    origin = request.headers.get("origin")
    if (
        request.method in {"POST", "PUT", "PATCH", "DELETE"}
        and origin
        and origin not in settings.cors_origins
    ):
        return JSONResponse(
            {"error": {"code": 403, "message": "Origin not allowed"}}, 403
        )
    if int(request.headers.get("content-length", "0")) > 2_000_000:
        return JSONResponse(
            {"error": {"code": 413, "message": "Upload limit is 2 MB"}}, 413
        )
    key = (
        request.client.host if request.client else "local",
        (
            "auth"
            if request.method == "POST"
            and request.url.path
            in {"/api/auth/login", "/api/auth/register", "/api/auth/demo"}
            else "api"
        ),
    )
    q = requests[key]
    now = time.monotonic()
    while q and q[0] < now - 60:
        q.popleft()
    if len(q) >= (30 if key[1] == "auth" else 600):
        return JSONResponse(
            {
                "error": {
                    "code": 429,
                    "message": "Request limit reached; retry in one minute",
                }
            },
            429,
        )
    q.append(now)
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    logger.info(
        json.dumps(
            dict(
                method=request.method,
                path=request.url.path,
                status=response.status_code,
                duration_ms=round((time.perf_counter() - start) * 1000, 2),
            )
        )
    )
    return response


@app.exception_handler(StarletteHTTPException)
async def http_error(request, exc):
    return JSONResponse(
        {"error": {"code": exc.status_code, "message": exc.detail}}, exc.status_code
    )


@app.exception_handler(RequestValidationError)
async def invalid(request, exc):
    return JSONResponse(
        {
            "error": {
                "code": 422,
                "message": "Validation failed",
                "details": [
                    {"field": ".".join(map(str, e["loc"])), "message": e["msg"]}
                    for e in exc.errors()
                ],
            }
        },
        422,
    )


@app.exception_handler(Exception)
async def unexpected_error(request, exc):
    logger.exception("Unhandled application error")
    return JSONResponse(
        {
            "error": {
                "code": 500,
                "message": "Unexpected server error; inspect server logs.",
            }
        },
        500,
    )


@app.get("/api/health")
def health():
    with engine.connect() as connection:
        connection.exec_driver_sql("SELECT 1")
    return dict(
        status="ok",
        classification_model=(ROOT / "models/classifier.joblib").exists(),
        rul_model=(ROOT / "models/rul.joblib").exists(),
    )


def login_response(user, response):
    response.set_cookie(
        "maintenai_session",
        token_for(user),
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
        max_age=28800,
        path="/",
    )
    return public_user(user)


@app.post("/api/auth/register", status_code=201)
def register(data: Register, response: Response, db: Session = Depends(get_db)):
    if db.scalar(select(User).where(User.email == data.email.lower())):
        raise HTTPException(409, "Email already registered")
    user = User(
        email=data.email.lower(),
        name=data.name,
        password_hash=passwords.hash(data.password),
    )
    db.add(user)
    db.flush()
    audit(db, user, "register")
    db.commit()
    return login_response(user, response)


@app.post("/api/auth/login")
def login(data: Credentials, response: Response, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == data.email.lower()))
    if not user or not passwords.verify(data.password, user.password_hash):
        raise HTTPException(401, "Invalid email or password")
    audit(db, user, "login")
    db.commit()
    return login_response(user, response)


@app.post("/api/auth/demo")
def demo(response: Response, db: Session = Depends(get_db)):
    if not settings.demo_enabled:
        raise HTTPException(403, "Demo login disabled")
    # Each demonstration gets its own tenant and never shares another visitor's records.
    user = User(
        email=f"demo-{secrets.token_hex(8)}@maintenai.local",
        name="Demo Engineer",
        password_hash=passwords.hash(secrets.token_urlsafe(32)),
    )
    db.add(user)
    db.flush()
    for name, location, kind in [
        ("CNC Mill 01", "Production floor A", "cnc"),
        ("CNC Lathe 02", "Production floor B", "cnc"),
        ("Hydraulic Pump 01", "Utility room", "pump"),
    ]:
        db.add(
            Machine(owner_id=user.id, name=name, location=location, machine_type=kind)
        )
    db.flush()
    machine = db.scalar(
        select(Machine).where(Machine.owner_id == user.id).order_by(Machine.id)
    )
    db.add(
        MaintenanceTask(
            machine_id=machine.id,
            title="Initial tool and coolant inspection",
            due_date=(date.today() + timedelta(days=2)).isoformat(),
            priority="medium",
            notes="Demonstration task; no physical inspection has occurred.",
        )
    )
    notify(
        db,
        user,
        None,
        "info",
        "Demo workspace created. Sensor readings are simulated; machine health is unknown until assessed.",
    )
    db.commit()
    return login_response(user, response)


@app.post("/api/auth/logout")
def logout(response: Response):
    response.delete_cookie("maintenai_session", path="/")
    return {"ok": True}


@app.get("/api/auth/me")
def me(user: User = Depends(current_user)):
    return public_user(user)


@app.put("/api/settings")
def settings_update(
    data: Preferences, user: User = Depends(current_user), db: Session = Depends(get_db)
):
    user.name = data.name
    user.preferences = data.model_dump(exclude={"name"})
    audit(db, user, "settings.update")
    db.commit()
    return public_user(user)


@app.get("/api/machines")
def machines(user: User = Depends(current_user), db: Session = Depends(get_db)):
    available = (ROOT / "models/classifier.joblib").exists()
    return [
        {**row(m), "model_available": available and m.machine_type == "cnc"}
        for m in db.scalars(
            select(Machine)
            .where(Machine.owner_id == user.id, Machine.archived == False)
            .order_by(Machine.id)
        ).all()
    ]


@app.post("/api/machines", status_code=201)
def machine_create(
    data: MachineInput,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    m = Machine(owner_id=user.id, **data.model_dump())
    db.add(m)
    db.flush()
    audit(db, user, "machine.create", {"id": m.id})
    db.commit()
    return row(m)


@app.put("/api/machines/{machine_id}")
def machine_update(
    machine_id: int,
    data: MachineInput,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    m = owned(db, user, machine_id)
    if m.machine_type != data.machine_type:
        m.status = "unknown"
    for k, v in data.model_dump().items():
        setattr(m, k, v)
    audit(db, user, "machine.update", {"id": m.id})
    db.commit()
    return row(m)


@app.delete("/api/machines/{machine_id}")
def machine_archive(
    machine_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)
):
    m = owned(db, user, machine_id)
    m.archived = True
    audit(db, user, "machine.archive", {"id": m.id})
    db.commit()
    return {"ok": True}


@app.get("/api/machines/{machine_id}")
def machine_detail(
    machine_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)
):
    m = owned(db, user, machine_id)
    readings = db.scalars(
        select(SensorReading)
        .where(SensorReading.machine_id == m.id)
        .order_by(SensorReading.id.desc())
        .limit(100)
    ).all()
    preds = db.scalars(
        select(Prediction)
        .where(Prediction.machine_id == m.id)
        .order_by(Prediction.id.desc())
        .limit(100)
    ).all()
    return {
        **row(m),
        "model_available": m.machine_type == "cnc"
        and (ROOT / "models/classifier.joblib").exists(),
        "readings": [row(r) for r in reversed(readings)],
        "predictions": [row(r) for r in preds],
    }


def predict_save(data, user, db, simulated=False):
    m = owned(db, user, data.machine_id)
    if m.machine_type != "cnc":
        raise HTTPException(
            422,
            "No appropriately trained failure classifier is available for this machine type",
        )
    values = data.model_dump(exclude={"machine_id"})
    result = infer(values)
    result["timestamp"] = datetime.now(timezone.utc).isoformat()
    result["simulated"] = simulated
    alert_threshold = user.preferences.get("alert_threshold", 0.5)
    previous = m.status
    m.status = (
        "critical"
        if result["failure_probability"] >= max(alert_threshold, result["threshold"])
        else result["condition"]
    )
    result["condition"] = m.status
    pred = Prediction(machine_id=m.id, inputs=values, result=result)
    db.add(pred)
    if m.status in {"attention", "critical"} and previous != m.status:
        notify(
            db,
            user,
            m.id,
            "failure",
            f"{m.name}: {m.status}; inspect the machine. Synthetic-domain model assessment.",
        )
    threshold = user.preferences.get("anomaly_threshold", 0)
    if result["anomaly_score"] < threshold:
        db.add(
            Anomaly(
                machine_id=m.id,
                score=result["anomaly_score"],
                threshold=threshold,
                values={**values, "simulated": simulated},
            )
        )
        recent = db.scalar(
            select(Notification).where(
                Notification.owner_id == user.id,
                Notification.machine_id == m.id,
                Notification.kind == "anomaly",
                Notification.created_at
                >= datetime.now(timezone.utc) - timedelta(minutes=10),
            )
        )
        if not recent:
            notify(
                db,
                user,
                m.id,
                "anomaly",
                f"{m.name}: unusual operating conditions detected.",
            )
    db.flush()
    return {**result, "id": pred.id, "machine_id": m.id}


@app.post("/api/predictions")
def predict(
    data: PredictInput,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    result = predict_save(data, user, db)
    audit(db, user, "prediction.create", {"id": result["id"]})
    db.commit()
    return result


@app.post("/api/predictions/batch")
async def batch(
    file: UploadFile = File(...),
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    content = await file.read(2_000_001)
    if len(content) > 2_000_000:
        raise HTTPException(413, "CSV too large")
    try:
        records = list(csv.DictReader(io.StringIO(content.decode("utf-8-sig"))))
        if not 1 <= len(records) <= 500:
            raise ValueError("Provide 1–500 records")
        validated = [PredictInput.model_validate(r) for r in records]
        for item in validated:
            m = owned(db, user, item.machine_id)
            if m.machine_type != "cnc":
                raise ValueError("CSV includes an unsupported machine type")
    except (ValueError, UnicodeDecodeError) as e:
        raise HTTPException(422, f"Invalid CSV: {e}")
    results = [predict_save(r, user, db) for r in validated]
    audit(db, user, "prediction.batch", {"count": len(results)})
    db.commit()
    return results


@app.get("/api/predictions")
def predictions(
    machine_id: int | None = None,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    q = select(Prediction).join(Machine).where(Machine.owner_id == user.id)
    if machine_id:
        q = q.where(Prediction.machine_id == machine_id)
    return [
        row(p) for p in db.scalars(q.order_by(Prediction.id.desc()).limit(500)).all()
    ]


@app.get("/api/anomalies")
def anomalies(
    machine_id: int | None = None,
    start: date | None = None,
    end: date | None = None,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    q = select(Anomaly).join(Machine).where(Machine.owner_id == user.id)
    if machine_id:
        q = q.where(Anomaly.machine_id == machine_id)
    if start:
        q = q.where(Anomaly.created_at >= datetime.combine(start, datetime.min.time()))
    if end:
        q = q.where(
            Anomaly.created_at
            < datetime.combine(end + timedelta(days=1), datetime.min.time())
        )
    return [row(a) for a in db.scalars(q.order_by(Anomaly.id.desc()).limit(500)).all()]


@app.post("/api/anomalies/detect")
def detect(
    data: PredictInput,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    result = predict_save(data, user, db)
    db.commit()
    return {
        "score": result["anomaly_score"],
        "threshold": user.preferences.get("anomaly_threshold", 0),
        "anomalous": result["anomaly_score"]
        < user.preferences.get("anomaly_threshold", 0),
    }


@app.get("/api/models")
def models(user: User = Depends(current_user)):
    return metrics()


@app.get("/api/explanations")
def global_explain(user: User = Depends(current_user)):
    return explain()


@app.get("/api/explanations/{prediction_id}")
def individual_explain(
    prediction_id: int,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    pred = db.get(Prediction, prediction_id)
    if not pred:
        raise HTTPException(404, "Prediction not found")
    owned(db, user, pred.machine_id, True)
    return explain(pred.inputs)


@app.get("/api/datasets")
def dataset(user: User = Depends(current_user)):
    path = ROOT / "datasets/ai4i2020.csv"
    if not path.exists():
        return {"available": False, "reason": "Download AI4I first"}
    df = pd.read_csv(path)
    numeric = df.select_dtypes("number")
    return dict(
        available=True,
        name="AI4I 2020",
        source="https://doi.org/10.24432/C5HS5C",
        license="CC BY 4.0",
        synthetic=True,
        records=len(df),
        features=[
            {"name": c, "dtype": str(df[c].dtype), "missing": int(df[c].isna().sum())}
            for c in df
        ],
        missing=int(df.isna().sum().sum()),
        duplicates=int(df.duplicated().sum()),
        feature_duplicates=int(
            df.drop(columns=["UDI", "UID", "Product ID"], errors="ignore")
            .duplicated()
            .sum()
        ),
        class_distribution=df["Machine failure"].value_counts().to_dict(),
        failure_modes={
            c: int(df[c].sum()) for c in ["TWF", "HDF", "PWF", "OSF", "RNF"]
        },
        preview=df.head(30).to_dict("records"),
        summary=numeric.describe().round(3).to_dict(),
    )


@app.get("/api/datasets/export")
def dataset_export(user: User = Depends(current_user)):
    path = ROOT / "datasets/ai4i2020.csv"
    if not path.exists():
        raise HTTPException(404, "Dataset not downloaded")
    return StreamingResponse(
        iter([path.read_bytes()]),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="ai4i2020.csv"'},
    )


@app.post("/api/datasets/import")
async def dataset_import(
    file: UploadFile = File(...),
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    content = await file.read(2_000_001)
    if len(content) > 2_000_000:
        raise HTTPException(413, "Upload limit is 2 MB")
    try:
        df = pd.read_csv(io.BytesIO(content))
        validate_dataset(df)
    except Exception as e:
        raise HTTPException(422, f"Invalid AI4I CSV: {e}")
    # Quarantine imports; importing must never silently replace training data or deployed models.
    dest = ROOT / "datasets/imports"
    dest.mkdir(exist_ok=True)
    name = f"{user.id}-{secrets.token_hex(8)}.csv"
    (dest / name).write_bytes(content)
    audit(db, user, "dataset.import", {"file": name, "records": len(df)})
    db.commit()
    return {
        "records": len(df),
        "missing": int(df.isna().sum().sum()),
        "duplicates": int(df.duplicated().sum()),
        "message": "Validated and stored separately. Retraining and review are required before deployment.",
    }


@app.get("/api/maintenance")
def tasks(user: User = Depends(current_user), db: Session = Depends(get_db)):
    rows = db.scalars(
        select(MaintenanceTask)
        .join(Machine)
        .where(Machine.owner_id == user.id)
        .order_by(MaintenanceTask.due_date)
    ).all()
    for m in db.scalars(
        select(MaintenanceTask)
        .join(Machine)
        .where(
            Machine.owner_id == user.id,
            MaintenanceTask.status != "completed",
            MaintenanceTask.due_date <= date.today().isoformat(),
        )
    ).all():
        message = f"Maintenance due: {m.title} ({m.due_date})"
        if not db.scalar(
            select(Notification).where(
                Notification.owner_id == user.id, Notification.message == message
            )
        ):
            notify(db, user, m.machine_id, "maintenance", message)
    db.commit()
    return [
        {
            **row(t),
            "overdue": t.due_date < date.today().isoformat()
            and t.status != "completed",
        }
        for t in rows
    ]


@app.post("/api/maintenance", status_code=201)
def task_create(
    data: TaskInput, user: User = Depends(current_user), db: Session = Depends(get_db)
):
    owned(db, user, data.machine_id)
    values = data.model_dump()
    values["due_date"] = data.due_date.isoformat()
    t = MaintenanceTask(**values)
    db.add(t)
    db.flush()
    audit(db, user, "maintenance.create", {"id": t.id})
    db.commit()
    return row(t)


@app.patch("/api/maintenance/{task_id}")
def task_update(
    task_id: int,
    data: TaskUpdate,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    t = db.get(MaintenanceTask, task_id)
    if not t:
        raise HTTPException(404, "Task not found")
    owned(db, user, t.machine_id, True)
    t.status = data.status
    audit(db, user, "maintenance.status", {"id": t.id, "status": t.status})
    db.commit()
    return row(t)


@app.get("/api/notifications")
def notifications(user: User = Depends(current_user), db: Session = Depends(get_db)):
    return [
        row(n)
        for n in db.scalars(
            select(Notification)
            .where(Notification.owner_id == user.id)
            .order_by(Notification.id.desc())
            .limit(500)
        ).all()
    ]


@app.patch("/api/notifications/{notification_id}")
def read_notification(
    notification_id: int,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    n = db.get(Notification, notification_id)
    if not n or n.owner_id != user.id:
        raise HTTPException(404, "Notification not found")
    n.read = True
    db.commit()
    return row(n)


@app.get("/api/dashboard")
def dashboard(
    days: int = Query(30, ge=1, le=365),
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    ms = db.scalars(
        select(Machine).where(Machine.owner_id == user.id, Machine.archived == False)
    ).all()
    since = datetime.now(timezone.utc) - timedelta(days=days)
    ps = db.scalars(
        select(Prediction)
        .join(Machine)
        .where(Machine.owner_id == user.id, Prediction.created_at >= since)
        .order_by(Prediction.id)
    ).all()
    trend = defaultdict(list)
    for p in ps:
        trend[p.created_at.date().isoformat()].append(p.result["failure_probability"])
    distribution = [
        {
            "name": label,
            "value": sum(
                1 for p in ps if low <= p.result["failure_probability"] < high
            ),
        }
        for label, low, high in [
            ("Low", 0, 0.2),
            ("Moderate", 0.2, 0.5),
            ("High", 0.5, 1.00001),
        ]
    ]
    return dict(
        total=len(ms),
        operational=sum(m.status == "operational" for m in ms),
        attention=sum(m.status == "attention" for m in ms),
        critical=sum(m.status == "critical" for m in ms),
        unknown=sum(m.status == "unknown" for m in ms),
        trend=[
            {"date": d, "health": round(100 * (1 - np.mean(v)), 2)}
            for d, v in trend.items()
        ],
        distribution=distribution,
        alerts=notifications(user, db)[:5],
        maintenance=tasks(user, db)[:5],
        machines=machines(user, db),
    )


@app.get("/api/rul")
def rul_info(user: User = Depends(current_user)):
    path = ROOT / "models/rul_evaluation.json"
    if not path.exists():
        return {
            "available": False,
            "reason": "NASA C-MAPSS FD001 files are required. Place train_FD001.txt, test_FD001.txt and RUL_FD001.txt in datasets/, then run python -m ml.rul.train. CNC RUL is not supported by AI4I.",
        }
    return {"available": True, **json.loads(path.read_text())}


@app.get("/api/rul/example")
def rul_example(user: User = Depends(current_user)):
    from ml.rul.train import read

    path = ROOT / "datasets/test_FD001.txt"
    if not path.exists():
        raise HTTPException(404, "FD001 test dataset unavailable")
    last = read(path).query("unit == 1").iloc[-1]
    return dict(
        cycle=int(last["cycle"]),
        settings=[float(last[f"setting_{i}"]) for i in range(1, 4)],
        sensors=[float(last[f"sensor_{i}"]) for i in range(1, 22)],
        source="Official FD001 test engine 1, last observed operating cycle",
    )


@app.post("/api/rul")
def rul_predict(
    data: RULInput, user: User = Depends(current_user), db: Session = Depends(get_db)
):
    import joblib

    path = ROOT / "models/rul.joblib"
    if not path.exists():
        raise HTTPException(
            503, "C-MAPSS model unavailable; no RUL value can be generated"
        )
    b = joblib.load(path)
    x = pd.DataFrame(
        [[data.cycle, *data.settings, *data.sensors]], columns=b["features"]
    )
    result = {
        "remaining_cycles": max(0, float(b["model"].predict(x)[0])),
        "version": b["version"],
        "equipment": "C-MAPSS FD001 turbofan engine",
        "limitations": "Dataset-domain estimate; not validated for CNC equipment.",
    }
    db.add(RULPrediction(owner_id=user.id, inputs=data.model_dump(), result=result))
    db.commit()
    return result


@app.get("/api/rul/history")
def rul_history(user: User = Depends(current_user), db: Session = Depends(get_db)):
    return [
        row(r)
        for r in db.scalars(
            select(RULPrediction)
            .where(RULPrediction.owner_id == user.id)
            .order_by(RULPrediction.id.desc())
            .limit(100)
        ).all()
    ]


@app.get("/api/reports/{kind}")
def report(
    kind: str,
    format: str = "csv",
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    sources = {
        "health": lambda: machines(user, db),
        "predictions": lambda: predictions(None, user, db),
        "maintenance": lambda: tasks(user, db),
        "models": lambda: [metrics()],
        "datasets": lambda: [dataset(user)],
    }
    if kind not in sources or format not in {"csv", "pdf"}:
        raise HTTPException(422, "Choose a valid report kind and csv or pdf format")
    records = sources[kind]()
    if format == "csv":
        output = io.StringIO()
        keys = list(dict.fromkeys(k for r in records for k in r)) or ["message"]
        writer = csv.DictWriter(output, fieldnames=keys)
        writer.writeheader()
        for record in records:
            safe = {}
            for k, v in record.items():
                text = json.dumps(v) if isinstance(v, (dict, list)) else str(v)
                safe[k] = (
                    "'" + text
                    if text.startswith(("=", "+", "-", "@", "\t", "\r"))
                    else text
                )
            writer.writerow(safe)
        payload = output.getvalue().encode()
        media = "text/csv"
    else:
        from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer
        from reportlab.lib.styles import getSampleStyleSheet
        from xml.sax.saxutils import escape

        out = io.BytesIO()
        styles = getSampleStyleSheet()
        story = [
            Paragraph(f"MaintenAI — {kind} report", styles["Title"]),
            Paragraph(
                "Synthetic-domain model results. Simulated sensor readings are explicitly labeled. No physical machine validation.",
                styles["Normal"],
            ),
            Spacer(1, 12),
        ]
        for record in records:
            for k, v in record.items():
                text = json.dumps(v) if isinstance(v, (dict, list)) else str(v)
                # Wrap verbose evaluation arrays to avoid overwide PDF lines.
                for offset in range(0, len(text), 120):
                    story.append(
                        Paragraph(
                            escape(
                                (str(k) + ": " if offset == 0 else "")
                                + text[offset : offset + 120]
                            ),
                            styles["Normal"],
                        )
                    )
            story.append(Spacer(1, 12))
        SimpleDocTemplate(out).build(story)
        payload = out.getvalue()
        media = "application/pdf"
    audit(db, user, "report.export", {"kind": kind, "format": format})
    db.commit()
    return StreamingResponse(
        iter([payload]),
        media_type=media,
        headers={
            "Content-Disposition": f'attachment; filename="maintenai-{kind}.{format}"'
        },
    )


@app.websocket("/api/ws/monitoring/{machine_id}")
async def monitoring(ws: WebSocket, machine_id: int, interval: float = 2):
    origin = ws.headers.get("origin")
    if origin not in settings.cors_origins:
        await ws.close(code=1008)
        return
    try:
        uid = decode(ws.cookies.get("maintenai_session", ""))
        with SessionLocal() as db:
            user = db.get(User, uid)
            if not user:
                raise HTTPException(401, "Invalid session")
            m = owned(db, user, machine_id)
            if m.machine_type != "cnc":
                raise HTTPException(422, "No supported model")
        bundle()
    except HTTPException:
        await ws.close(code=1008)
        return
    await ws.accept()
    interval = max(1, min(30, interval))
    rng = random.Random()
    wear = rng.uniform(20, 160)
    try:
        for _ in range(1800):
            air = 300 + rng.gauss(0, 1.5)
            wear = min(260, wear + 0.3)
            values = dict(
                machine_id=machine_id,
                quality="M",
                air_temperature=round(air, 2),
                process_temperature=round(air + 10 + rng.gauss(0, 0.5), 2),
                rotational_speed=round(rng.uniform(1200, 2100), 1),
                torque=round(rng.uniform(25, 65), 2),
                tool_wear=round(wear, 2),
            )

            def save():
                with SessionLocal() as db:
                    user = db.get(User, uid)
                    owned(db, user, machine_id)
                    result = predict_save(PredictInput(**values), user, db, True)
                    reading = SensorReading(
                        machine_id=machine_id,
                        values={k: v for k, v in values.items() if k != "machine_id"},
                        simulated=True,
                    )
                    db.add(reading)
                    db.commit()
                    return dict(
                        **values,
                        **{
                            "result": result,
                            "timestamp": result["timestamp"],
                            "simulated": True,
                        },
                    )

            result = await asyncio.to_thread(save)
            await ws.send_json(result)
            await asyncio.sleep(interval)
    except (WebSocketDisconnect, RuntimeError, HTTPException):
        pass
