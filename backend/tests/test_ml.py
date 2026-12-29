import numpy as np
import pandas as pd
import pytest
from ml.preprocessing.features import Features, preprocessor, validate_dataset, RAW
from backend.app.core.config import ROOT
from backend.app.services.inference import infer, metrics, bundle


def test_feature_engineering_and_no_target_leakage():
    df = pd.read_csv(ROOT / "datasets/ai4i2020.csv")
    X = validate_dataset(df)
    assert list(X) == RAW and not set(
        ["UID", "UDI", "Product ID", "Machine failure", "TWF"]
    ).intersection(X)
    row = Features().transform(X.head(1)).iloc[0]
    assert row.temperature_difference == pytest.approx(
        row.process_temperature - row.air_temperature
    )
    assert row.mechanical_power == pytest.approx(
        row.torque * row.rotational_speed * 2 * np.pi / 60
    )
    assert np.isfinite(preprocessor().fit_transform(X)).all()


def test_missing_columns_rejected():
    with pytest.raises(ValueError):
        validate_dataset(pd.DataFrame({"quality": ["M"]}))


def test_split_disjoint_and_saved_metrics():
    splits = np.load(ROOT / "models/split_indices.npz")
    a, b, c = (set(splits[k]) for k in ["train", "validation", "test"])
    assert not (a & b or a & c or b & c)
    assert len(a | b | c) == 10000
    m = metrics()
    assert sum(sum(r) for r in m["test"]["confusion_matrix"]) == 2000
    assert (
        m["best_model"]
        == max(m["validation"], key=lambda r: (r["pr_auc"], r["f1"]))["name"]
    )


def test_repeatable_model_inference():
    v = dict(
        quality="M",
        air_temperature=300,
        process_temperature=310,
        rotational_speed=1500,
        torque=40,
        tool_wear=100,
    )
    a, b = infer(v), infer(v)
    assert a == b
    assert np.isfinite(a["failure_probability"])
    d = pd.read_csv(ROOT / "datasets/ai4i2020.csv")
    X = validate_dataset(d)
    for name, est in [("base", bundle()["base"]), ("calibrated", bundle()["model"])]:
        probabilities = est.predict_proba(X.head(200))
        assert np.isfinite(probabilities).all(), name
        assert np.allclose(probabilities.sum(axis=1), 1)
