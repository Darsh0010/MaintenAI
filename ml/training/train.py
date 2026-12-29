"""Reproducible train/validation/test evaluation, with training-only CV and calibration."""

from pathlib import Path
import json, time, hashlib
import numpy as np
import pandas as pd
import joblib
from sklearn.model_selection import train_test_split, GridSearchCV, StratifiedKFold
from sklearn.pipeline import Pipeline
from sklearn.linear_model import LogisticRegression
from sklearn.tree import DecisionTreeClassifier
from sklearn.ensemble import RandomForestClassifier, IsolationForest
from sklearn.svm import SVC
from sklearn.calibration import CalibratedClassifierCV, calibration_curve
from sklearn.multioutput import MultiOutputClassifier
from sklearn.metrics import (
    accuracy_score,
    precision_score,
    recall_score,
    f1_score,
    roc_auc_score,
    average_precision_score,
    confusion_matrix,
    classification_report,
    roc_curve,
    precision_recall_curve,
    brier_score_loss,
)
from xgboost import XGBClassifier
from ml.preprocessing.features import RAW, validate_dataset, preprocessor

ROOT = Path(__file__).resolve().parents[2]


def evaluate(y, p, threshold):
    pred = p >= threshold
    fpr, tpr, _ = roc_curve(y, p)
    precision, recall, _ = precision_recall_curve(y, p)
    return dict(
        accuracy=accuracy_score(y, pred),
        precision=precision_score(y, pred, zero_division=0),
        recall=recall_score(y, pred),
        f1=f1_score(y, pred),
        roc_auc=roc_auc_score(y, p),
        pr_auc=average_precision_score(y, p),
        brier=brier_score_loss(y, p),
        confusion_matrix=confusion_matrix(y, pred).tolist(),
        classification_report=classification_report(
            y, pred, output_dict=True, zero_division=0
        ),
        roc_curve=dict(x=fpr.tolist(), y=tpr.tolist()),
        pr_curve=dict(x=recall.tolist(), y=precision.tolist()),
    )


def main():
    data = ROOT / "datasets/ai4i2020.csv"
    df = pd.read_csv(data)
    X = validate_dataset(df)
    y = df["Machine failure"]
    train, test = train_test_split(
        np.arange(len(df)), test_size=0.2, random_state=42, stratify=y
    )
    train, val = train_test_split(
        train, test_size=0.25, random_state=42, stratify=y.iloc[train]
    )
    cv = StratifiedKFold(3, shuffle=True, random_state=42)
    candidates = {
        "Logistic Regression": (
            LogisticRegression(
                class_weight="balanced",
                max_iter=2000,
                solver="liblinear",
                random_state=42,
            ),
            {"classifier__C": [0.1, 1]},
        ),
        "Decision Tree": (
            DecisionTreeClassifier(class_weight="balanced", random_state=42),
            {"classifier__max_depth": [4, 8]},
        ),
        "Random Forest": (
            RandomForestClassifier(
                n_estimators=160, class_weight="balanced", random_state=42, n_jobs=-1
            ),
            {"classifier__max_depth": [8, None]},
        ),
        "XGBoost": (
            XGBClassifier(
                n_estimators=180,
                max_depth=4,
                learning_rate=0.07,
                n_jobs=2,
                random_state=42,
                eval_metric="logloss",
            ),
            {"classifier__max_depth": [3, 5]},
        ),
        "Support Vector Machine": (
            SVC(class_weight="balanced", probability=True, random_state=42),
            {"classifier__C": [1, 10]},
        ),
    }
    comparisons = []
    fitted = {}
    for name, (model, grid) in candidates.items():
        start = time.perf_counter()
        search = GridSearchCV(
            Pipeline([("preprocess", preprocessor()), ("classifier", model)]),
            grid,
            cv=cv,
            scoring="average_precision",
            n_jobs=1,
        )
        search.fit(X.iloc[train], y.iloc[train])
        calibrated = CalibratedClassifierCV(
            search.best_estimator_, method="sigmoid", cv=cv
        )
        calibrated.fit(X.iloc[train], y.iloc[train])
        training = time.perf_counter() - start
        prediction_start = time.perf_counter()
        p = calibrated.predict_proba(X.iloc[val])[:, 1]
        inference_ms = (time.perf_counter() - prediction_start) / len(val) * 1000
        if not np.isfinite(p).all():
            raise ValueError(f"Non-finite probabilities from {name}")
        uncalibrated = search.best_estimator_.predict_proba(X.iloc[val])[:, 1]
        fraction, mean_prediction = calibration_curve(
            y.iloc[val], p, n_bins=8, strategy="quantile"
        )
        thresholds = np.linspace(0.05, 0.8, 76)
        threshold = float(max(thresholds, key=lambda t: f1_score(y.iloc[val], p >= t)))
        metrics = evaluate(y.iloc[val], p, threshold)
        metrics.update(
            name=name,
            threshold=threshold,
            training_seconds=training,
            cv_pr_auc=float(search.best_score_),
            params=search.best_params_,
            inference_ms_per_record=inference_ms,
            uncalibrated_brier=float(brier_score_loss(y.iloc[val], uncalibrated)),
            calibration_curve=dict(
                predicted=mean_prediction.tolist(), observed=fraction.tolist()
            ),
        )
        comparisons.append(metrics)
        fitted[name] = (calibrated, search.best_estimator_)
        print(name, "validation PR-AUC", round(metrics["pr_auc"], 4), flush=True)
    best = max(comparisons, key=lambda m: (m["pr_auc"], m["f1"]))
    calibrated, base = fitted[best["name"]]
    start = time.perf_counter()
    p = calibrated.predict_proba(X.iloc[test])[:, 1]
    inference = (time.perf_counter() - start) / len(test) * 1000
    test_metrics = evaluate(y.iloc[test], p, best["threshold"])
    test_metrics["inference_ms_per_record"] = inference
    prep = preprocessor().fit(X.iloc[train])
    transformed = prep.transform(X.iloc[train])
    anomaly = IsolationForest(
        n_estimators=150, contamination=0.03, random_state=42, n_jobs=-1
    ).fit(transformed)
    modes = MultiOutputClassifier(
        RandomForestClassifier(
            n_estimators=120,
            class_weight="balanced",
            max_depth=10,
            random_state=42,
            n_jobs=-1,
        )
    )
    mode_names = ["TWF", "HDF", "PWF", "OSF"]
    mode_pipe = Pipeline([("preprocess", preprocessor()), ("classifier", modes)])
    mode_pipe.fit(X.iloc[train], df.iloc[train][mode_names])
    mode_eval = {}
    for i, probs in enumerate(mode_pipe.predict_proba(X.iloc[test])):
        mode_eval[mode_names[i]] = evaluate(
            df.iloc[test][mode_names[i]], probs[:, 1], 0.5
        )
    version = "ai4i-" + hashlib.sha256(data.read_bytes()).hexdigest()[:8] + "-v1"
    report = dict(
        version=version,
        best_model=best["name"],
        selection="Validation average precision (PR-AUC), F1 as tie-breaker",
        threshold=best["threshold"],
        seed=42,
        split=dict(train=len(train), validation=len(val), test=len(test)),
        validation=comparisons,
        test=test_metrics,
        modes=mode_eval,
        calibration="Training-fold sigmoid calibration; held-out test Brier score reported. Dataset-domain probabilities only; no real-equipment calibration.",
        dataset_sha256=hashlib.sha256(data.read_bytes()).hexdigest(),
    )
    bundle = dict(
        model=calibrated,
        base=base,
        anomaly_preprocessor=prep,
        anomaly=anomaly,
        modes=mode_pipe,
        mode_names=mode_names,
        version=version,
        threshold=best["threshold"],
        background=X.iloc[train].sample(32, random_state=42),
        explanation_sample=X.iloc[test].sample(40, random_state=42),
    )
    (ROOT / "models").mkdir(exist_ok=True)
    joblib.dump(bundle, ROOT / "models/classifier.joblib")
    (ROOT / "models/evaluation.json").write_text(json.dumps(report, indent=2))
    np.savez(ROOT / "models/split_indices.npz", train=train, validation=val, test=test)
    print(
        json.dumps(
            dict(
                best=best["name"],
                test={
                    k: test_metrics[k]
                    for k in [
                        "accuracy",
                        "precision",
                        "recall",
                        "f1",
                        "pr_auc",
                        "roc_auc",
                        "brier",
                        "inference_ms_per_record",
                    ]
                },
            ),
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
