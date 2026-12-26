from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from datetime import datetime, timedelta, timezone
from typing import Annotated
import uuid
import jwt
from fastapi import Depends, HTTPException, Request
from sqlmodel import Session, select

from SelfyAPI.config import settings
from SelfyAPI.database import get_session

ph = PasswordHasher()

def hash_password(password: str) -> str:
    return ph.hash(password)

def verify_password(plain_password: str, hashed_password: str) -> bool:
    try:
        ph.verify(hashed_password, plain_password)
        return True
    except VerifyMismatchError:
        return False

def create_access_token(data: dict) -> str:
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + timedelta(minutes=15)
    to_encode.update({"exp": expire, "type": "access"})
    encoded_jwt = jwt.encode(to_encode, settings.secret_key, algorithm="HS256")
    return encoded_jwt

def create_refresh_token(data: dict) -> str:
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + timedelta(days=30)
    to_encode.update({"exp": expire, "type": "refresh"})
    encoded_jwt = jwt.encode(to_encode, settings.secret_key, algorithm="HS256")
    return encoded_jwt

def _decode_access_payload(request: Request) -> dict:
    token = request.cookies.get("access_token")
    if token is None:
        raise HTTPException(status_code=401, detail="Not authenticated")

    raw_token = token.removeprefix("Bearer ")

    try:
        payload = jwt.decode(raw_token, settings.secret_key, algorithms=["HS256"])
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")

    if payload.get("type") != "access":
        raise HTTPException(status_code=401, detail="Invalid token type")
    return payload

def get_current_user_id(request: Request, session: Annotated[Session, Depends(get_session)]) -> uuid.UUID:
    """Fast 0-query auth dependency when JWT carries `uid` (falls back to DB lookup for legacy tokens)."""
    payload = _decode_access_payload(request)
    uid = payload.get("uid")
    if uid:
        try:
            return uuid.UUID(str(uid))
        except ValueError:
            pass
    username = payload.get("sub")
    from SelfyAPI.models.user import User
    user = session.exec(select(User).where(User.username == username)).first()
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user.id

def get_current_user(request: Request, session: Annotated[Session, Depends(get_session)]):
    payload = _decode_access_payload(request)
    username = payload.get("sub")
    from SelfyAPI.models.user import User
    user = session.exec(select(User).where(User.username == username)).first()
    if not user:
        raise HTTPException(status_code=401, detail="User not found")

    return user


