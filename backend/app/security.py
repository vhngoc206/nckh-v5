"""Đăng nhập: mật khẩu băm bcrypt, phiên bằng JWT (Bearer). JWT_SECRET đặt ở biến môi trường khi deploy."""
from __future__ import annotations

import os, secrets
from datetime import timedelta

import bcrypt, jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from .db import SessionLocal, User, init_db, now

JWT_SECRET = os.environ.get("JWT_SECRET") or secrets.token_urlsafe(48)
if not os.environ.get("JWT_SECRET"):
    print("!! JWT_SECRET chưa đặt — dùng khóa tạm, mọi phiên đăng nhập mất khi server khởi động lại.")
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


def make_token(user: User) -> str:
    return jwt.encode({"sub": str(user.id), "role": user.role, "exp": now() + timedelta(days=JWT_DAYS)},
                      JWT_SECRET, algorithm="HS256")


def optional_user(cred: HTTPAuthorizationCredentials | None = Depends(bearer), db: Session = Depends(get_db)) -> User | None:
    if not cred:
        return None
    try:
        uid = int(jwt.decode(cred.credentials, JWT_SECRET, algorithms=["HS256"])["sub"])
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
    """Tạo/cập nhật tài khoản quản trị từ ADMIN_EMAIL + ADMIN_PASSWORD (đặt ở biến môi trường Render)."""
    email, pw = os.environ.get("ADMIN_EMAIL", "").strip().lower(), os.environ.get("ADMIN_PASSWORD", "")
    if not email or not pw:
        return
    u = db.query(User).filter(User.email == email).first()
    if u is None:
        db.add(User(email=email, name="Quản trị viên", password_hash=hash_pw(pw), role="admin"))
    else:
        u.role = "admin"
        if not check_pw(pw, u.password_hash):
            u.password_hash = hash_pw(pw)
    db.commit()
