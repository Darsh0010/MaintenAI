"""Download FD001 only from NASA's published resource; fail with manual guidance."""

from pathlib import Path
from urllib.request import urlopen
import ssl, io, zipfile, hashlib, json
import certifi

ROOT = Path(__file__).resolve().parents[1]
URL = "https://data.nasa.gov/docs/legacy/CMAPSSData.zip"
if __name__ == "__main__":
    try:
        raw = urlopen(
            URL, context=ssl.create_default_context(cafile=certifi.where()), timeout=60
        ).read()
        with zipfile.ZipFile(io.BytesIO(raw)) as z:
            for name in ["train_FD001.txt", "test_FD001.txt", "RUL_FD001.txt"]:
                member = next(n for n in z.namelist() if Path(n).name == name)
                data = z.read(member)
                (ROOT / "datasets" / name).write_bytes(data)
                print(name, hashlib.sha256(data).hexdigest())
        print("Downloaded original FD001 files from", URL)
    except Exception as e:
        raise SystemExit(
            f"NASA download unavailable: {e}. Follow datasets/README.md and manually provide FD001 files. RUL stays unavailable until trained."
        )
