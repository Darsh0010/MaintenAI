"""Persist an exploratory analysis derived only from the downloaded original dataset."""

from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import pandas as pd, json
from ml.preprocessing.features import validate_dataset

ROOT = Path(__file__).resolve().parents[1]
if __name__ == "__main__":
    df = pd.read_csv(ROOT / "datasets/ai4i2020.csv")
    x = validate_dataset(df)
    modes = ["TWF", "HDF", "PWF", "OSF", "RNF"]
    report = dict(
        records=len(df),
        missing=df.isna().sum().to_dict(),
        duplicate_rows=int(df.duplicated().sum()),
        feature_duplicates=int(x.duplicated().sum()),
        class_distribution=df["Machine failure"].value_counts().to_dict(),
        failure_modes=df[modes].sum().to_dict(),
        overlapping_mode_records=int((df[modes].sum(axis=1) > 1).sum()),
        numeric_summary=x.describe().to_dict(),
        quality_distribution=x.quality.value_counts().to_dict(),
    )
    (ROOT / "models/eda.json").write_text(json.dumps(report, indent=2))
    print("Saved models/eda.json")
