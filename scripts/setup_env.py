"""Generate local configuration once; never overwrite an existing environment file."""

from pathlib import Path
import secrets

ROOT = Path(__file__).resolve().parents[1]
if __name__ == "__main__":
    target = ROOT / ".env"
    if target.exists():
        print(".env already exists; left unchanged.")
    else:
        target.write_text(
            "DATABASE_URL=sqlite:///"
            + (ROOT / "maintenai.db").as_posix()
            + "\nSECRET_KEY="
            + secrets.token_hex(32)
            + "\nPOSTGRES_PASSWORD="
            + secrets.token_hex(24)
            + '\nCORS_ORIGINS=["http://localhost:5173","http://localhost:8080"]\nDEMO_ENABLED=true\nCOOKIE_SECURE=false\n'
        )
        try:
            target.chmod(0o600)
        except OSError:
            pass
        print("Created local .env with generated secrets. No credentials were printed.")
