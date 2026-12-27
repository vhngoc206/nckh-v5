"""API ShopMart × Model V5 (FastAPI). Phục vụ luôn giao diện React đã build (dist/) để chỉ cần một link web."""
from __future__ import annotations

import os, random, string
from datetime import date, timedelta, timezone

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from . import dynamic, learning, v5
from .db import ModelRun, Order, PriceChange, ProductLot, ProductState, Review, SessionLocal, User, VoucherUse, now
from .security import admin_email, admin_user, check_pw, current_user, get_db, hash_pw, make_token

app = FastAPI(title="ShopMart × Model V5", version="1.0")
app.add_middleware(CORSMiddleware, allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
                   allow_methods=["*"], allow_headers=["*"])

VOUCHERS = {"TUOINGON": (10, 50000), "FREESHIP": (0, 25000), "CHAOBAN": (15, 40000)}
UNDO = "Hoàn tác"
VN = timezone(timedelta(hours=7))          # giờ Việt Nam (máy chủ Vercel chạy giờ UTC)
FREE_SHIP = 300_000
SHIP_FEE = 25_000
STATUSES = ["Chờ xác nhận", "Đang giao", "Đã hoàn thành", "Đã hủy"]



# ------------------------------------------------------------------ tiện ích
def need_model() -> dict:
    m = v5.model()
    if m is None:
        raise HTTPException(503, "Chưa có kết quả model V5 (chạy model/build_v5.py để dựng từ FRN-50K)")
    return m


def products_by_id() -> dict[str, dict]:
    return {p["id"]: p for p in need_model()["products"]}


def states(db: Session) -> dict[str, ProductState]:
    return {s.product_id: s for s in db.query(ProductState).all()}


def get_state(db: Session, p: dict) -> ProductState:
    s = db.get(ProductState, p["id"])
    if s is None:
        s = ProductState(product_id=p["id"], current_ratio=p["stats"]["last_discount"] or 1.0, stock=int(round(p["v5"]["Q"])))
        db.add(s); db.flush()
    return s


def ratings(db: Session) -> dict[str, tuple[float, int]]:
    rows = db.query(Review.product_id, func.avg(Review.rating), func.count(Review.id)).group_by(Review.product_id).all()
    return {pid: (round(float(a), 1), int(n)) for pid, a, n in rows}


def today() -> date:
    return now().astimezone(VN).date()


def lots(db: Session) -> dict[str, int]:
    """Số ngày còn bán được, tính cả hôm nay (0 = đã quá hạn)."""
    t = today()
    return {x.product_id: max(0, (date.fromisoformat(x.expires_on) - t).days + 1) for x in db.query(ProductLot)}


def ui(db: Session, p: dict) -> dict:
    return v5.to_ui(p, db.get(ProductState, p["id"]), ratings(db).get(p["id"]), lots(db).get(p["id"]))


def user_out(u: User) -> dict:
    return dict(id=u.id, name=u.name, email=u.email, phone=u.phone, address=u.address, role=u.role)


def vn_time(t) -> str:
    return (t if t.tzinfo else t.replace(tzinfo=timezone.utc)).astimezone(VN).strftime("%d/%m/%Y %H:%M")


def order_out(o: Order) -> dict:
    return dict(id=o.code, createdAt=vn_time(o.created_at), items=o.items, subtotal=o.subtotal,
                discount=o.discount, shippingFee=o.shipping_fee, totalAmount=o.total, customerName=o.customer_name,
                phone=o.phone, email=o.email, address=o.address, notes=o.notes, paymentMethod=o.payment_method,
                status=o.status)


# ------------------------------------------------------------------ đăng nhập
class RegisterIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=6, max_length=128)
    phone: str = ""
    address: str = ""


class LoginIn(BaseModel):
    email: str
    password: str


class ProfileIn(BaseModel):
    name: str | None = None
    phone: str | None = None
    address: str | None = None


@app.post("/api/auth/register")
def register(body: RegisterIn, db: Session = Depends(get_db)):
    email = body.email.strip().lower()
    if "@" not in email:
        raise HTTPException(400, "Email không hợp lệ")
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(409, "Email này đã có tài khoản, hãy đăng nhập")
    u = User(email=email, name=body.name.strip(), phone=body.phone.strip(), address=body.address.strip(),
             password_hash=hash_pw(body.password), role="admin" if email == admin_email() else "customer")
    db.add(u); db.commit()
    return dict(token=make_token(u, db), user=user_out(u))


@app.post("/api/auth/login")
def login(body: LoginIn, db: Session = Depends(get_db)):
    u = db.query(User).filter(User.email == body.email.strip().lower()).first()
    if u is None or not check_pw(body.password, u.password_hash):
        raise HTTPException(401, "Sai email hoặc mật khẩu")
    if u.role != "admin" and u.email == admin_email():      # ADMIN_EMAIL đặt sau khi đã đăng ký
        u.role = "admin"; db.commit()
    return dict(token=make_token(u, db), user=user_out(u))


@app.get("/api/auth/me")
def me(u: User = Depends(current_user)):
    return user_out(u)


@app.patch("/api/auth/me")
def update_me(body: ProfileIn, u: User = Depends(current_user), db: Session = Depends(get_db)):
    u = db.merge(u)
    for k in ("name", "phone", "address"):
        if getattr(body, k) is not None:
            setattr(u, k, getattr(body, k).strip())
    db.commit()
    return user_out(u)


# ------------------------------------------------------------------ sản phẩm & dữ liệu thật
@app.get("/api/health")
def health(db: Session = Depends(get_db)):
    m = v5.model()
    return dict(ok=True, model=bool(m), admin_email_set="@" in admin_email(),
                admin_account=db.query(User).filter(User.role == "admin").first() is not None, db=SessionLocal.kw["bind"].dialect.name,
                built_at=m["meta"]["built_at"] if m else None)


@app.get("/api/meta")
def meta():
    m = need_model()
    return dict(meta={k: v for k, v in m["meta"].items() if k != "dates"}, dates=m["meta"]["dates"],
                categories=[dict({k: v for k, v in c.items() if k != "world"}, label=v5.cat_label(c["category"]))
                            for c in m["categories"]],
                daily=m["daily"])


@app.get("/api/products")
def list_products(db: Session = Depends(get_db)):
    st, rt, lt = states(db), ratings(db), lots(db)
    return [v5.to_ui(p, st.get(p["id"]), rt.get(p["id"]), lt.get(p["id"])) for p in need_model()["products"]]


@app.get("/api/products/{pid}/history")
def product_history(pid: str):
    p = products_by_id().get(pid)
    if p is None:
        raise HTTPException(404, "Không có sản phẩm")
    return dict(dates=need_model()["meta"]["dates"], **p["history"], stats=p["stats"], v5=p["v5"])


@app.get("/api/img/{pid}.svg")
def product_image(pid: str):
    p = products_by_id().get(pid)
    if p is None:
        raise HTTPException(404)
    return Response(v5.product_svg(p), media_type="image/svg+xml", headers={"Cache-Control": "public, max-age=86400"})


@app.get("/api/v5/whatif")
def whatif(product: str, delta: float):
    p = products_by_id().get(product)
    if p is None:
        raise HTTPException(404, "Không có sản phẩm")
    if not 0.5 <= delta <= 1.0:
        raise HTTPException(400, "δ phải trong [0,5; 1]")
    out = v5.whatif(p, delta); out["price"] = v5.price_of(p["base_price"], delta)
    return out


@app.get("/api/v5/curve")
def v5_curve(product: str):
    p = products_by_id().get(product)
    if p is None:
        raise HTTPException(404, "Không có sản phẩm")
    return v5.curve(p)


# ------------------------------------------------------------------ đánh giá
class ReviewIn(BaseModel):
    productId: str
    rating: int = Field(ge=1, le=5)
    comment: str = Field(default="", max_length=2000)


def review_out(r: Review) -> dict:
    return dict(id=str(r.id), productId=r.product_id, author=r.author, rating=r.rating,
                date=r.created_at.strftime("%d/%m/%Y"), comment=r.comment)


@app.get("/api/reviews")
def list_reviews(db: Session = Depends(get_db)):
    return [review_out(r) for r in db.query(Review).order_by(Review.id.desc()).limit(500)]


@app.post("/api/reviews")
def add_review(body: ReviewIn, u: User = Depends(current_user), db: Session = Depends(get_db)):
    if body.productId not in products_by_id():
        raise HTTPException(404, "Không có sản phẩm")
    r = Review(product_id=body.productId, user_id=u.id, author=u.name, rating=body.rating, comment=body.comment.strip())
    db.add(r); db.commit()
    return review_out(r)


# ------------------------------------------------------------------ đơn hàng
class OrderItemIn(BaseModel):
    productId: str
    quantity: int = Field(ge=1, le=999)


class OrderIn(BaseModel):
    items: list[OrderItemIn] = Field(min_length=1)
    customerName: str = Field(min_length=1)
    phone: str = Field(min_length=3)
    email: str = ""
    address: str = Field(min_length=3)
    notes: str = ""
    paymentMethod: str = "cod"
    voucher: str | None = None


@app.post("/api/orders")
def place_order(body: OrderIn, u: User = Depends(current_user), db: Session = Depends(get_db)):
    """Giá và tổng tiền tính lại ở server theo giá đang áp dụng; trừ tồn kho trong cùng giao dịch."""
    P, rt = products_by_id(), ratings(db); items, subtotal = [], 0
    for it in body.items:
        p = P.get(it.productId)
        if p is None:
            raise HTTPException(404, f"Không có sản phẩm {it.productId}")
        s = get_state(db, p)
        if not s.active:
            raise HTTPException(409, "Sản phẩm đang tạm ẩn")
        if s.stock < it.quantity:
            raise HTTPException(409, f"{p['display']['name']} chỉ còn {s.stock} sản phẩm")
        s.stock -= it.quantity; s.updated_at = now()
        x = v5.to_ui(p, s, rt.get(p["id"])); subtotal += x["current"]*it.quantity
        items.append(dict(product={k: x[k] for k in ("id", "name", "category", "image", "unit", "base", "current", "stock", "status")},
                          quantity=it.quantity))
    vc = (body.voucher or "").upper()
    if vc == "CHAOBAN" and db.query(Order).filter(Order.user_id == u.id, Order.status != "Đã hủy").first():
        raise HTTPException(409, "Mã CHAOBAN chỉ dùng cho đơn đầu tiên")
    pct, cap = VOUCHERS.get(vc, (0, 0))
    discount = min(cap, subtotal*pct/100) if pct else 0
    ship = 0 if subtotal >= FREE_SHIP or (body.voucher or "").upper() == "FREESHIP" else SHIP_FEE
    code = "SM-" + "".join(random.choices(string.digits, k=6))
    while db.query(Order).filter(Order.code == code).first():
        code = "SM-" + "".join(random.choices(string.digits, k=6))
    o = Order(code=code, user_id=u.id, items=items, subtotal=subtotal, discount=discount, shipping_fee=ship,
              total=max(0, subtotal - discount + ship), customer_name=body.customerName.strip(), phone=body.phone.strip(),
              email=(body.email or u.email).strip(), address=body.address.strip(), notes=body.notes.strip(),
              payment_method=body.paymentMethod if body.paymentMethod in ("cod", "vietqr", "momo") else "cod")
    db.add(o)
    if vc in VOUCHERS:
        db.add(VoucherUse(code=vc, user_id=u.id, order_code=code, discount=discount + (SHIP_FEE if vc == "FREESHIP" and subtotal < FREE_SHIP else 0)))
    db.commit()
    return order_out(o)


@app.get("/api/orders/mine")
def my_orders(u: User = Depends(current_user), db: Session = Depends(get_db)):
    return [order_out(o) for o in db.query(Order).filter(Order.user_id == u.id).order_by(Order.id.desc())]


# ------------------------------------------------------------------ quản trị
class StatusIn(BaseModel):
    status: str


class ProductPatch(BaseModel):
    current: int | None = None          # giá bán (đ)
    stock: int | None = Field(default=None, ge=0)
    status: str | None = None


@app.get("/api/admin/orders")
def all_orders(_: User = Depends(admin_user), db: Session = Depends(get_db)):
    return [order_out(o) for o in db.query(Order).order_by(Order.id.desc()).limit(1000)]


@app.patch("/api/admin/orders/{code}")
def set_order_status(code: str, body: StatusIn, _: User = Depends(admin_user), db: Session = Depends(get_db)):
    o = db.query(Order).filter(Order.code == code).first()
    if o is None:
        raise HTTPException(404, "Không có đơn")
    if body.status not in STATUSES:
        raise HTTPException(400, "Trạng thái không hợp lệ")
    if body.status == "Đã hủy" and o.status != "Đã hủy":          # hoàn tồn kho
        for it in o.items:
            s = db.get(ProductState, it["product"]["id"])
            if s:
                s.stock += it["quantity"]
    o.status = body.status; db.commit()
    return order_out(o)


def order_up_to(db: Session, p: dict) -> int:
    """Nhập cho đủ Q; kho đang có nhiều hơn Q thì giữ nguyên, không tự làm mất hàng."""
    return max(get_state(db, p).stock, int(round(p["v5"]["Q"])))


def _apply(db: Session, p: dict, ratio: float, stock: int, source: str, uid: int):
    s = get_state(db, p)
    db.add(PriceChange(product_id=p["id"], old_ratio=s.current_ratio, new_ratio=ratio, old_stock=s.stock, new_stock=stock,
                       source=source, user_id=uid))
    s.current_ratio, s.stock, s.updated_at = ratio, stock, now()


@app.post("/api/admin/products/{pid}/apply-v5")
def apply_v5(pid: str, u: User = Depends(admin_user), db: Session = Depends(get_db)):
    p = products_by_id().get(pid)
    if p is None:
        raise HTTPException(404, "Không có sản phẩm")
    _apply(db, p, p["v5"]["delta"], order_up_to(db, p), "V5", u.id); db.commit()
    return ui(db, p)


@app.post("/api/admin/apply-v5-all")
def apply_v5_all(u: User = Depends(admin_user), db: Session = Depends(get_db)):
    tag = "V5#" + "".join(random.choices(string.ascii_lowercase + string.digits, k=8))     # cùng nhãn = cùng một lần bấm
    for p in need_model()["products"]:
        _apply(db, p, p["v5"]["delta"], order_up_to(db, p), tag, u.id)
    db.commit()
    return list_products(db)


def _batch(c: PriceChange) -> str:
    return c.source.split("#", 1)[1] if "#" in c.source else f"r{c.id}"


def _last_action(db: Session) -> tuple[str, list[PriceChange]]:
    """Lần điều chỉnh gần nhất chưa hoàn tác (một lần bấm "áp dụng tất cả" gồm nhiều dòng)."""
    rows = db.query(PriceChange).order_by(PriceChange.id.desc()).limit(3000).all()
    undone = {_batch(c) for c in rows if c.source.startswith(UNDO)}
    todo = [c for c in rows if not c.source.startswith(UNDO) and _batch(c) not in undone]
    if not todo:
        return "", []
    b = _batch(todo[0])
    return b, [c for c in todo if _batch(c) == b]


@app.get("/api/admin/undo")
def undo_info(_: User = Depends(admin_user), db: Session = Depends(get_db)):
    b, rows = _last_action(db); P = products_by_id()
    if not rows:
        return dict(batch=None, count=0, label="")
    name = P[rows[0].product_id]["display"]["name"] if rows[0].product_id in P else rows[0].product_id
    return dict(batch=b, count=len(rows), label=name if len(rows) == 1 else f"{len(rows)} sản phẩm")


class UndoIn(BaseModel):
    batch: str


@app.post("/api/admin/undo")
def undo(body: UndoIn, u: User = Depends(admin_user), db: Session = Depends(get_db)):
    """Trả giá về mức trước đó; tồn kho cộng lại phần chênh lệch nên hàng khách đã mua trong lúc đó vẫn được trừ."""
    b, rows = _last_action(db); P = products_by_id()
    if not rows or b != body.batch:
        raise HTTPException(409, "Đã có thay đổi mới hơn, hãy tải lại trang rồi thử lại")
    for c in rows:
        if c.product_id in P:
            s = get_state(db, P[c.product_id])
            _apply(db, P[c.product_id], c.old_ratio, max(0, s.stock + c.old_stock - c.new_stock), f"{UNDO}#{b}", u.id)
    db.commit()
    return list_products(db)


@app.patch("/api/admin/products/{pid}")
def patch_product(pid: str, body: ProductPatch, u: User = Depends(admin_user), db: Session = Depends(get_db)):
    p = products_by_id().get(pid)
    if p is None:
        raise HTTPException(404, "Không có sản phẩm")
    s = get_state(db, p)
    ratio = s.current_ratio if body.current is None else max(0.3, min(1.5, body.current/p["base_price"]))
    _apply(db, p, ratio, s.stock if body.stock is None else body.stock, "thủ công", u.id)
    if body.status is not None:
        s.active = body.status != "Tạm ẩn"
    db.commit()
    return ui(db, p)


@app.get("/api/admin/price-history")
def price_history(_: User = Depends(admin_user), db: Session = Depends(get_db)):
    P = products_by_id(); out = []
    for c in db.query(PriceChange).order_by(PriceChange.id.desc()).limit(300):
        p = P.get(c.product_id)
        if p:
            out.append(dict(id=c.id, productId=c.product_id, name=p["display"]["name"],
                            oldPrice=v5.price_of(p["base_price"], c.old_ratio), newPrice=v5.price_of(p["base_price"], c.new_ratio),
                            oldRatio=c.old_ratio, newRatio=c.new_ratio, oldStock=c.old_stock, newStock=c.new_stock,
                            source=c.source.split("#")[0], at=vn_time(c.created_at)))
    return out


# ------------------------------------------------------------------ hạn dùng, học từ đơn web, số liệu lưu lại
class LotIn(BaseModel):
    days: int | None = Field(default=None, ge=1, le=60)       # None = hàng mới, bỏ theo dõi hạn


@app.put("/api/admin/products/{pid}/lot")
def set_lot(pid: str, body: LotIn, _: User = Depends(admin_user), db: Session = Depends(get_db)):
    p = products_by_id().get(pid)
    if p is None:
        raise HTTPException(404, "Không có sản phẩm")
    x = db.get(ProductLot, pid)
    if body.days is None:
        if x:
            db.delete(x)
    else:
        e = (today() + timedelta(days=body.days - 1)).isoformat()
        if x:
            x.expires_on, x.updated_at = e, now()
        else:
            db.add(ProductLot(product_id=pid, expires_on=e))
    db.commit()
    return ui(db, p)


@app.get("/api/admin/products/{pid}/clearance")
def clearance(pid: str, stock: int, days: int, _: User = Depends(admin_user)):
    p = products_by_id().get(pid)
    if p is None:
        raise HTTPException(404, "Không có sản phẩm")
    if not (1 <= stock <= dynamic.MAX_STOCK and 1 <= days <= dynamic.MAX_DAYS):
        raise HTTPException(400, f"Tính được cho 1–{dynamic.MAX_STOCK} phần và 1–{dynamic.MAX_DAYS} ngày")
    return dynamic.plan(p, stock, days, today().weekday())


@app.get("/api/admin/learning")
def web_learning(_: User = Depends(admin_user), db: Session = Depends(get_db)):
    need_model()
    return learning.summary(db)


@app.get("/api/admin/model-runs")
def model_runs(_: User = Depends(admin_user), db: Session = Depends(get_db)):
    m = need_model(); b = m["meta"]["built_at"] + "|" + m["meta"]["version"]
    if db.get(ModelRun, b) is None:
        db.add(ModelRun(built_at=b, version=m["meta"]["version"],
                        summary=[dict(label=v5.cat_label(c["category"]), delta=round(c["delta_V5"], 3), certified=c["certified"], gamma=round(c["gamma"], 2))
                                 for c in m["categories"]]))
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
    return [dict(version=r.version, builtAt=r.built_at.split("|")[0][:16].replace("T", " "), at=vn_time(r.first_seen), summary=r.summary)
            for r in db.query(ModelRun).order_by(ModelRun.first_seen.desc()).limit(20)]


@app.get("/api/admin/daily")
def web_daily(_: User = Depends(admin_user), db: Session = Depends(get_db)):
    """Doanh số web 14 ngày gần nhất và lượt dùng mã giảm giá."""
    t = today(); D = {(t - timedelta(days=i)).isoformat(): [0, 0, 0.0] for i in range(13, -1, -1)}
    for o in db.query(Order).filter(Order.status != "Đã hủy", Order.created_at >= now() - timedelta(days=15)):
        c = o.created_at if o.created_at.tzinfo else o.created_at.replace(tzinfo=timezone.utc); k = c.astimezone(VN).date().isoformat()
        if k in D:
            D[k][0] += 1; D[k][1] += sum(i["quantity"] for i in o.items); D[k][2] += o.total
    vs = db.query(VoucherUse.code, func.count(VoucherUse.id), func.sum(VoucherUse.discount)).group_by(VoucherUse.code).all()
    return dict(days=[dict(date=k, orders=a, units=b, revenue=r) for k, (a, b, r) in D.items()],
                vouchers=[dict(code=c, uses=n, discount=float(s or 0)) for c, n, s in vs])


@app.get("/api/admin/stats")
def admin_stats(_: User = Depends(admin_user), db: Session = Depends(get_db)):
    orders = db.query(Order).filter(Order.status != "Đã hủy").all()
    return dict(orders=len(orders), revenue=float(sum(o.total for o in orders)), customers=db.query(User).filter(User.role == "customer").count())


# ------------------------------------------------------------------ giao diện React
DIST = os.environ.get("STATIC_DIR", os.path.join(os.path.dirname(__file__), "..", "..", "dist"))
if os.path.isdir(DIST):
    app.mount("/assets", StaticFiles(directory=os.path.join(DIST, "assets")), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str):
        if path.startswith("api/"):
            raise HTTPException(404)
        f = os.path.join(DIST, path)
        if path and os.path.isfile(f) and os.path.realpath(f).startswith(os.path.realpath(DIST)):
            return FileResponse(f)
        return FileResponse(os.path.join(DIST, "index.html"))
