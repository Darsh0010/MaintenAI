"""Train FD001 baseline with grouped engine validation and official independent test units."""

from pathlib import Path
import json, hashlib
import numpy as np
import pandas as pd
import joblib
from sklearn.model_selection import GroupShuffleSplit, GridSearchCV, GroupKFold
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score

ROOT = Path(__file__).resolve().parents[2]
COLS = (
    ["unit", "cycle"]
    + [f"setting_{i}" for i in range(1, 4)]
    + [f"sensor_{i}" for i in range(1, 22)]
)


def read(path):
    d = pd.read_csv(path, sep=r"\s+", header=None)
    if d.shape[1] != 26:
        raise ValueError("Expected 26 C-MAPSS columns")
    d.columns = COLS
    if d.isna().any().any():
        raise ValueError("Missing C-MAPSS values")
    return d


def main():
    required = [
        ROOT / "datasets" / n
        for n in ["train_FD001.txt", "test_FD001.txt", "RUL_FD001.txt"]
    ]
    if not all(p.exists() for p in required):
        raise SystemExit(
            "C-MAPSS FD001 unavailable. Follow datasets/README.md; no RUL values will be fabricated."
        )
    train, test = map(read, required[:2])
    features = COLS[1:]
    target = (train.groupby("unit").cycle.transform("max") - train.cycle).clip(
        upper=125
    )
    a, b = next(
        GroupShuffleSplit(n_splits=1, test_size=0.2, random_state=42).split(
            train, groups=train.unit
        )
    )
    search = GridSearchCV(
        RandomForestRegressor(
            n_estimators=150, min_samples_leaf=5, random_state=42, n_jobs=-1
        ),
        {"max_depth": [10, 18]},
        cv=GroupKFold(3),
        scoring="neg_mean_absolute_error",
    )
    search.fit(train.iloc[a][features], target.iloc[a], groups=train.iloc[a].unit)
    validation = search.predict(train.iloc[b][features])
    validation_mae = mean_absolute_error(target.iloc[b], validation)
    model = search.best_estimator_
    model.fit(train[features], target)
    last = (
        test.sort_values(["unit", "cycle"]).groupby("unit").tail(1).sort_values("unit")
    )
    actual = pd.read_csv(required[2], sep=r"\s+", header=None).iloc[:, 0].to_numpy()
    if len(actual) != len(last):
        raise ValueError("Official test RUL label count does not match engine count")
    predicted = np.maximum(0, model.predict(last[features]))
    version = "cmapss-fd001-" + hashlib.sha256(required[0].read_bytes()).hexdigest()[:8]
    report = dict(
        version=version,
        equipment="C-MAPSS FD001 turbofan engines",
        target_cap=125,
        validation_mae=float(validation_mae),
        test_mae=float(mean_absolute_error(actual, predicted)),
        test_rmse=float(np.sqrt(mean_squared_error(actual, predicted))),
        test_r2=float(r2_score(actual, predicted)),
        engine_count=len(last),
        curve=[
            dict(unit=int(u), actual=float(a), predicted=float(p))
            for u, a, p in zip(last.unit, actual, predicted)
        ],
        limitations="Snapshot random-forest baseline, not a sequence model. Training target capped at 125 cycles; official test targets uncapped. Unit-wise validation; official test files are independent of training units.",
    )
    trajectory = test[test.unit == 1].copy()
    trajectory["actual"] = trajectory.cycle.max() - trajectory.cycle + actual[0]
    trajectory["predicted"] = np.maximum(0, model.predict(trajectory[features]))
    report["degradation"] = trajectory[["cycle", "actual", "predicted"]].to_dict(
        "records"
    )
    report["source"] = "https://data.nasa.gov/dataset/cmapss-jet-engine-simulated-data"
    report["dataset_sha256"] = {
        p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in required
    }
    joblib.dump(
        dict(model=model, features=features, version=version),
        ROOT / "models/rul.joblib",
    )
    (ROOT / "models/rul_evaluation.json").write_text(json.dumps(report, indent=2))
    print(
        json.dumps(
            {
                k: report[k]
                for k in [
                    "version",
                    "test_mae",
                    "test_rmse",
                    "test_r2",
                    "validation_mae",
                    "engine_count",
                ]
            },
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
