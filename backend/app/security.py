"""Đăng nhập: mật khẩu băm bcrypt, phiên bằng JWT (Bearer).

Khóa ký JWT: biến môi trường JWT_SECRET nếu có; nếu không, tự sinh một lần và lưu trong bảng app_config.
Quản trị viên: người đăng ký bằng ADMIN_EMAIL (hoặc tạo sẵn nếu đặt thêm ADMIN_PASSWORD)."""
from __future__ import annotations

import os, secrets
from datetime import timedelta

import bcrypt, jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .db import AppConfig, SessionLocal, User, init_db, now

_secret: str | None = os.environ.get("JWT_SECRET") or None


def jwt_secret(db: Session) -> str:
    global _secret
    if _secret:
        return _secret
    row = db.get(AppConfig, "jwt_secret")
    if row is None:
        try:
            db.add(AppConfig(key="jwt_secret", value=secrets.token_urlsafe(48))); db.commit()
        except IntegrityError:          # hai máy chủ cùng tạo một lúc
            db.rollback()
        row = db.get(AppConfig, "jwt_secret")
    _secret = row.value
    return _secret


def admin_email() -> str:
    return os.environ.get("ADMIN_EMAIL", "").strip().lower()
JWT_DAYS = 7
bearer = HTTPBearer(auto_error=False)


_ready = False


def get_db():
    """Lần gọi đầu tiên tạo bảng + tài khoản quản trị (cần cho Vercel, nơi sự kiện startup không chắc được gọi)."""
    global _ready
    db = SessionLocal()
    if not _ready:
        init_db()
        ensure_admin(db)
        _ready = True
    try:
        yield db
    finally:
        db.close()


def hash_pw(pw: str) -> str:
    return bcrypt.hashpw(pw.encode("utf-8")[:72], bcrypt.gensalt()).decode()


def check_pw(pw: str, h: str) -> bool:
    try:
        return bcrypt.checkpw(pw.encode("utf-8")[:72], h.encode())
    except ValueError:
        return False


def make_token(user: User, db: Session) -> str:
    return jwt.encode({"sub": str(user.id), "role": user.role, "exp": now() + timedelta(days=JWT_DAYS)},
                      jwt_secret(db), algorithm="HS256")


def optional_user(cred: HTTPAuthorizationCredentials | None = Depends(bearer), db: Session = Depends(get_db)) -> User | None:
    if not cred:
        return None
    try:
        uid = int(jwt.decode(cred.credentials, jwt_secret(db), algorithms=["HS256"])["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        return None
    return db.get(User, uid)


def current_user(u: User | None = Depends(optional_user)) -> User:
    if u is None:
        raise HTTPException(401, "Bạn cần đăng nhập")
    return u


def admin_user(u: User = Depends(current_user)) -> User:
    if u.role != "admin":
        raise HTTPException(403, "Chỉ tài khoản quản trị mới dùng được chức năng này")
    return u


def ensure_admin(db: Session):
    """ADMIN_EMAIL: tài khoản có email này là quản trị (tự đăng ký trên web).
    Nếu đặt thêm ADMIN_PASSWORD thì tạo sẵn / cập nhật mật khẩu cho tài khoản đó."""
    email, pw = admin_email(), os.environ.get("ADMIN_PASSWORD", "")
    if not email:
        return
    u = db.query(User).filter(User.email == email).first()
    if u is None and pw:
        db.add(User(email=email, name="Quản trị viên", password_hash=hash_pw(pw), role="admin"))
    elif u is not None:
        u.role = "admin"
        if pw and not check_pw(pw, u.password_hash):
            u.password_hash = hash_pw(pw)
    db.commit()
