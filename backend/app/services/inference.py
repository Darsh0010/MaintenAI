from functools import lru_cache
import json
import joblib
import pandas as pd
import numpy as np
from fastapi import HTTPException
from backend.app.core.config import ROOT
from ml.preprocessing.features import RAW


@lru_cache(maxsize=1)
def bundle():
    path = ROOT / "models/classifier.joblib"
    if not path.exists():
        raise HTTPException(
            503, "Classification model not trained. Run python -m ml.training.train"
        )
    return joblib.load(path)


def metrics():
    path = ROOT / "models/evaluation.json"
    return (
        json.loads(path.read_text())
        if path.exists()
        else {
            "available": False,
            "reason": "Train the classifier to generate genuine evaluation results.",
        }
    )


def infer(values):
    b = bundle()
    x = pd.DataFrame([{k: values[k] for k in RAW}])
    p = float(b["model"].predict_proba(x)[0, 1])
    mode_prob = b["modes"].predict_proba(x)
    modes = [
        {"mode": name, "score": float(prob[0, 1]), "detected": bool(prob[0, 1] >= 0.5)}
        for name, prob in zip(b["mode_names"], mode_prob)
    ]
    transformed = b["anomaly_preprocessor"].transform(x)
    score = float(b["anomaly"].decision_function(transformed)[0])
    return dict(
        condition="attention" if p >= b["threshold"] else "operational",
        failure_probability=p,
        threshold=b["threshold"],
        failure_modes=modes,
        anomaly_score=score,
        model_version=b["version"],
        actions=(
            [
                "Inspect tool wear, lubrication and cooling; validate readings before intervention."
            ]
            if p >= b["threshold"]
            else ["Continue scheduled inspections."]
        ),
        limitations="Synthetic AI4I operating-point classification, not a forecast horizon. Failure-mode scores are uncalibrated indicators. Random failures cannot reliably be predicted.",
    )


@lru_cache(maxsize=1)
def explainer():
    import shap

    b = bundle()
    prep = b["base"].named_steps["preprocess"]
    background = prep.transform(b["background"])
    model = b["base"].named_steps["classifier"]
    return (
        shap.Explainer(
            model.predict_proba,
            shap.maskers.Independent(background),
            algorithm="permutation",
            seed=42,
        ),
        prep,
    )


def explain(values=None):
    b = bundle()
    ex, prep = explainer()
    sample = (
        pd.DataFrame([{k: values[k] for k in RAW}])
        if values
        else b["explanation_sample"]
    )
    x = prep.transform(sample)
    result = ex(x, max_evals=2 * x.shape[1] + 1)
    names = prep.named_steps["columns"].get_feature_names_out().tolist()
    vals = np.asarray(result.values)[:, :, 1]
    return dict(
        features=names,
        contributions=vals[0].tolist() if values else None,
        base_value=float(np.asarray(result.base_values)[0, 1]),
        global_importance=np.abs(vals).mean(axis=0).tolist(),
        summary=vals.tolist(),
        feature_values=x.tolist(),
        output="Uncalibrated base classifier probability. The deployed calibrated ensemble has a different output; these SHAP values explain only the base classifier.",
        model_version=b["version"],
    )
