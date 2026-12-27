"""Kết nối cơ sở dữ liệu và các bảng.

DATABASE_URL lấy từ biến môi trường (Neon/Supabase Postgres khi deploy). Không đặt → SQLite cục bộ để chạy thử.
"""
from __future__ import annotations

import os
from datetime import datetime, timezone

from sqlalchemy import JSON, Boolean, DateTime, Float, ForeignKey, Integer, String, Text, create_engine
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, sessionmaker


_URL_KEYS = ("DATABASE_URL", "POSTGRES_URL", "STORAGE_DATABASE_URL", "STORAGE_POSTGRES_URL", "STORAGE_URL")


def _find_postgres_url() -> str:
    """DATABASE_URL, hoặc biến mà tích hợp Neon của Vercel tạo ra (có thể có tiền tố như STORAGE_)."""
    for k in _URL_KEYS:
        if os.environ.get(k, "").strip():
            return os.environ[k].strip()
    cands = [(k, v.strip()) for k, v in os.environ.items() if v.strip().startswith(("postgres://", "postgresql://"))]
    cands.sort(key=lambda kv: ("UNPOOLED" in kv[0] or "NON_POOLING" in kv[0], "DATABASE_URL" not in kv[0], kv[0]))
    return cands[0][1] if cands else ""


def _db_url() -> str:
    url = _find_postgres_url()
    if not url:
        return "sqlite:///" + os.path.join(os.path.dirname(__file__), "..", "local.db")
    if url.startswith("postgres://"):
        url = "postgresql://" + url[len("postgres://"):]
    if url.startswith("postgresql://"):
        url = "postgresql+psycopg://" + url[len("postgresql://"):]
    return url


DB_URL = _db_url()
if DB_URL.startswith("sqlite"):
    engine = create_engine(DB_URL, connect_args={"check_same_thread": False})
elif os.environ.get("VERCEL"):
    # Hàm serverless: không giữ pool; tắt prepared statement để chạy qua pooler của Neon
    from sqlalchemy.pool import NullPool
    engine = create_engine(DB_URL, poolclass=NullPool, connect_args={"prepare_threshold": None})
else:
    engine = create_engine(DB_URL, pool_pre_ping=True, pool_recycle=280, connect_args={"prepare_threshold": None})
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def now() -> datetime:
    return datetime.now(timezone.utc)


class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(120))
    phone: Mapped[str] = mapped_column(String(40), default="")
    address: Mapped[str] = mapped_column(String(300), default="")
    password_hash: Mapped[str] = mapped_column(String(100))
    role: Mapped[str] = mapped_column(String(20), default="customer")      # customer | admin
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class ProductState(Base):
    """Trạng thái bán hàng của sản phẩm trên web (giá đang áp dụng, tồn kho). Lịch sử bán lấy từ FRN-50K."""
    __tablename__ = "product_state"
    product_id: Mapped[str] = mapped_column(String(60), primary_key=True)
    current_ratio: Mapped[float] = mapped_column(Float, default=1.0)       # δ đang áp dụng = giá bán / giá niêm yết
    stock: Mapped[int] = mapped_column(Integer, default=0)
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class PriceChange(Base):
    __tablename__ = "price_changes"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    product_id: Mapped[str] = mapped_column(String(60), index=True)
    old_ratio: Mapped[float] = mapped_column(Float)
    new_ratio: Mapped[float] = mapped_column(Float)
    old_stock: Mapped[int] = mapped_column(Integer, default=0)
    new_stock: Mapped[int] = mapped_column(Integer, default=0)
    source: Mapped[str] = mapped_column(String(30), default="V5")          # V5 | thủ công
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class Order(Base):
    __tablename__ = "orders"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    code: Mapped[str] = mapped_column(String(30), unique=True, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    items: Mapped[list] = mapped_column(JSON)
    subtotal: Mapped[float] = mapped_column(Float)
    discount: Mapped[float] = mapped_column(Float, default=0)
    shipping_fee: Mapped[float] = mapped_column(Float, default=0)
    total: Mapped[float] = mapped_column(Float)
    customer_name: Mapped[str] = mapped_column(String(120))
    phone: Mapped[str] = mapped_column(String(40))
    email: Mapped[str] = mapped_column(String(255))
    address: Mapped[str] = mapped_column(String(300))
    notes: Mapped[str] = mapped_column(Text, default="")
    payment_method: Mapped[str] = mapped_column(String(20), default="cod")
    status: Mapped[str] = mapped_column(String(30), default="Chờ xác nhận")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class ProductLot(Base):
    """Hạn dùng của lô hàng đang bán (admin nhập). Không có dòng nào → coi là hàng mới."""
    __tablename__ = "product_lots"
    product_id: Mapped[str] = mapped_column(String(60), primary_key=True)
    expires_on: Mapped[str] = mapped_column(String(10))                    # YYYY-MM-DD, giờ Việt Nam
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class VoucherUse(Base):
    __tablename__ = "voucher_uses"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    code: Mapped[str] = mapped_column(String(30), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    order_code: Mapped[str] = mapped_column(String(30))
    discount: Mapped[float] = mapped_column(Float, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class ModelRun(Base):
    """Mỗi bản kết quả model từng chạy trên web (một dòng cho mỗi lần dựng lại)."""
    __tablename__ = "model_runs"
    built_at: Mapped[str] = mapped_column(String(40), primary_key=True)
    version: Mapped[str] = mapped_column(String(20))
    summary: Mapped[list] = mapped_column(JSON)                            # [{label, delta, certified, gamma}]
    first_seen: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class AppConfig(Base):
    """Cấu hình lưu trong DB (vd. khóa ký JWT tự sinh) để không phải đặt biến bí mật khi deploy."""
    __tablename__ = "app_config"
    key: Mapped[str] = mapped_column(String(60), primary_key=True)
    value: Mapped[str] = mapped_column(Text)


class Review(Base):
    __tablename__ = "reviews"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    product_id: Mapped[str] = mapped_column(String(60), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    author: Mapped[str] = mapped_column(String(120))
    rating: Mapped[int] = mapped_column(Integer)
    comment: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


def init_db():
    Base.metadata.create_all(engine)
