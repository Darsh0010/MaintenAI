from datetime import datetime, timedelta, timezone
import jwt
from pwdlib import PasswordHash
from fastapi import Depends, HTTPException, Request
from sqlalchemy.orm import Session
from .config import settings
from .database import get_db
from backend.app.models.entities import User

passwords = PasswordHash.recommended()


def token_for(user):
    return jwt.encode(
        {"sub": str(user.id), "exp": datetime.now(timezone.utc) + timedelta(hours=8)},
        settings.secret_key,
        algorithm="HS256",
    )


def decode(token):
    try:
        return int(jwt.decode(token, settings.secret_key, algorithms=["HS256"])["sub"])
    except (jwt.InvalidTokenError, ValueError, KeyError):
        raise HTTPException(401, "Authentication required")


def current_user(request: Request, db: Session = Depends(get_db)):
    token = request.cookies.get("maintenai_session")
    if not token:
        raise HTTPException(401, "Authentication required")
    user = db.get(User, decode(token))
    if not user:
        raise HTTPException(401, "Invalid session")
    return user
