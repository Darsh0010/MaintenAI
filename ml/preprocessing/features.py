import numpy as np
import pandas as pd
from sklearn.base import BaseEstimator, TransformerMixin
from sklearn.compose import ColumnTransformer
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.pipeline import Pipeline
from sklearn.impute import SimpleImputer

RAW = [
    "quality",
    "air_temperature",
    "process_temperature",
    "rotational_speed",
    "torque",
    "tool_wear",
]
NUM = RAW[1:] + ["temperature_difference", "mechanical_power"]
RENAME = {
    "Type": "quality",
    "Air temperature [K]": "air_temperature",
    "Process temperature [K]": "process_temperature",
    "Rotational speed [rpm]": "rotational_speed",
    "Torque [Nm]": "torque",
    "Tool wear [min]": "tool_wear",
}


class Features(BaseEstimator, TransformerMixin):
    def fit(self, X, y=None):
        return self

    def transform(self, X):
        d = pd.DataFrame(X, columns=RAW).copy()
        d["temperature_difference"] = d.process_temperature - d.air_temperature
        d["mechanical_power"] = d.torque * d.rotational_speed * 2 * np.pi / 60
        return d


def preprocessor():
    return Pipeline(
        [
            ("features", Features()),
            (
                "columns",
                ColumnTransformer(
                    [
                        (
                            "numeric",
                            Pipeline(
                                [
                                    ("impute", SimpleImputer(strategy="median")),
                                    ("scale", StandardScaler()),
                                ]
                            ),
                            NUM,
                        ),
                        (
                            "quality",
                            OneHotEncoder(handle_unknown="ignore", sparse_output=False),
                            ["quality"],
                        ),
                    ]
                ),
            ),
        ]
    )


def validate_dataset(df):
    required = list(RENAME) + ["Machine failure", "TWF", "HDF", "PWF", "OSF", "RNF"]
    missing = sorted(set(required) - set(df))
    if missing:
        raise ValueError(f"Missing required columns: {missing}")
    if not df["Type"].isin(["L", "M", "H"]).all():
        raise ValueError("Quality must be L, M or H")
    for name in required[1:]:
        if name == "Type":
            continue
        if not np.isfinite(pd.to_numeric(df[name], errors="coerce")).all():
            raise ValueError(f"Invalid or missing values: {name}")
    for name in ["Machine failure", "TWF", "HDF", "PWF", "OSF", "RNF"]:
        if not df[name].isin([0, 1]).all():
            raise ValueError(f"Invalid binary target: {name}")
    for name in list(RENAME)[1:]:
        if (df[name] < 0).any():
            raise ValueError(f"Negative sensor values: {name}")
    return df.rename(columns=RENAME)[RAW]
