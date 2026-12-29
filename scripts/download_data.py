"""Download the original UCI archive; never substitute synthetic training records."""

from pathlib import Path
from urllib.request import urlopen
import zipfile, io, hashlib, ssl
import certifi

ROOT = Path(__file__).resolve().parents[1]
URL = "https://archive.ics.uci.edu/static/public/601/ai4i+2020+predictive+maintenance+dataset.zip"
if __name__ == "__main__":
    try:
        data = urlopen(
            URL, timeout=60, context=ssl.create_default_context(cafile=certifi.where())
        ).read()
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            name = next(n for n in archive.namelist() if n.endswith("ai4i2020.csv"))
            target = ROOT / "datasets/ai4i2020.csv"
            target.write_bytes(archive.read(name))
        print(
            f"Downloaded {target}; sha256={hashlib.sha256(target.read_bytes()).hexdigest()}"
        )
    except Exception as e:
        raise SystemExit(
            f"Download unavailable: {e}. Manually download AI4I from UCI dataset 601 and put ai4i2020.csv in datasets/."
        )
