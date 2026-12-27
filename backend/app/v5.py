"""Đọc kết quả model V5 (data/v5_model.json do model/build_v5.py sinh từ FRN-50K) và tính khuyến nghị cho web.

Không cần scipy lúc chạy: các phép tính trực tuyến (PN-KM, lợi nhuận kỳ vọng) chỉ dùng numpy.
"""
from __future__ import annotations

import json, os
from functools import lru_cache

import numpy as np

DATA_PATH = os.environ.get("V5_MODEL_PATH", os.path.join(os.path.dirname(__file__), "data", "v5_model.json"))
Q_CAP = (2.0, 5.0)
PALETTE = ["#2f6b4f", "#a4552c", "#3d5a80", "#8a6d1f", "#6b4f8a", "#2a7f7f", "#7a3b4f", "#4f6b2f"]


@lru_cache(maxsize=1)
def model() -> dict | None:
    if not os.path.exists(DATA_PATH):
        return None
    with open(DATA_PATH, encoding="utf-8") as f:
        m = json.load(f)
    from .catalog import build_index
    idx = build_index(m["products"])
    for p in m["products"]:                 # giá niêm yết minh họa theo mặt hàng (FRN chỉ có tỉ lệ giá δ)
        p["display"] = idx[p["id"]]; p["base_price"] = p["display"]["price"]
    m["best_sellers"] = [p["id"] for p in sorted(m["products"], key=lambda p: -(p["stats"]["sales_90d"] or 0))[:12]]
    return m


def categories() -> dict[int, dict]:
    m = model()
    return {c["category"]: c for c in m["categories"]} if m else {}


def cat_label(c: int) -> str:
    from .catalog import CATEGORIES
    return f"Nhóm {c} – {CATEGORIES[c][0]}" if c in CATEGORIES else f"Nhóm hàng {c}"


def ratios(h: dict) -> np.ndarray:
    """Tỉ lệ giá δ theo ngày; δ = 0 trong dữ liệu gốc là thiếu giá nên coi như giá gốc."""
    d = np.array(h["discount"], float)
    return np.clip(np.where(d <= 0.01, 1.0, d), 0.5, 1.0)


def km_quantile(times_obs, times_cen, q):
    times = np.concatenate([times_obs, times_cen]).astype(float)
    events = np.concatenate([np.ones(len(times_obs)), np.zeros(len(times_cen))])
    o = np.argsort(times, kind="stable"); times, events = times[o], events[o]
    n, surv, i = len(times), 1.0, 0
    while i < n:
        j = i
        while j < n and times[j] == times[i]:
            j += 1
        surv *= (1 - events[i:j].sum()/(n - i))
        if surv <= 1 - q:
            return float(max(times[i], 1e-3))
        i = j
    return float(max(times[-1]*1.5 if n else 1.0, 1e-3))


def km_curve(times_obs, times_cen):
    """Đường sống sót Kaplan–Meier Ŝ(t) = P(u > t): các mốc t và giá trị Ŝ ngay sau mỗi mốc."""
    times = np.concatenate([times_obs, times_cen]).astype(float)
    ev = np.concatenate([np.ones(len(times_obs)), np.zeros(len(times_cen))])
    ts = np.unique(times); surv, out = 1.0, []
    for t in ts:
        surv *= 1 - ev[times == t].sum()/(times >= t).sum(); out.append(surv)
    return ts, np.array(out)


def _mean_upto(ts, S, x):
    """E[min(u, x)] = tích phân Ŝ(t) từ 0 đến x (Ŝ giữ nguyên giá trị cuối sau mốc cuối)."""
    left = np.concatenate([[0.0], ts]); right = np.concatenate([ts, [np.inf]]); val = np.concatenate([[1.0], S])
    return float((val*np.clip(np.minimum(right, x) - left, 0, None)).sum())


def _evaluate(p: dict, delta: float) -> dict:
    """Cầu, lượng đặt và lợi nhuận/ngày cùng lấy từ MỘT phân phối cầu chuẩn hóa u = s/δ^γ (KM, toàn bộ 97 ngày):
    Q = δ^γ·F̂⁻¹(cr);  E[bán] = δ^γ·E[min(u, Q/δ^γ)];  E[lợi nhuận] = δ·E[bán] − k·Q (đơn vị: giá niêm yết)."""
    cat = categories()[p["category"]]; g, k = cat["gamma"], model()["meta"]["k_cost"]
    h = p["history"]; s = np.array(h["sales"], float); d = ratios(h)
    c = np.array(h["stockout_hours"]) > 0; u = s/d**g; sc = delta**g
    cr = float(np.clip((delta - k)/delta, 0.01, 0.99))
    Q = float(max(min(km_quantile(u[~c], u[c], cr)*sc, Q_CAP[0]*s.max() + Q_CAP[1]), 1.0))
    ts, S = km_curve(u[~c], u[c]); sales = sc*_mean_upto(ts, S, Q/sc)
    return dict(Q=Q, cr=cr, demand=sc*_mean_upto(ts, S, ts[-1]), sales=sales, profit=delta*sales - k*Q)


def whatif(p: dict, delta: float) -> dict:
    cat = categories()[p["category"]]; r, full = _evaluate(p, delta), _evaluate(p, 1.0)
    return dict(delta=round(delta, 3), Q=round(r["Q"], 1), critical_ratio=round(r["cr"], 3), expected_demand=round(r["demand"], 2),
                expected_sales=round(r["sales"], 2), expected_profit_rel=round(r["profit"], 3),
                profit_at_list=round(full["profit"], 3),
                inside_A_d=bool(cat["A_d"][0] - 0.005 <= delta <= cat["A_d"][1] + 0.005))


def curve(p: dict) -> list[dict]:
    """what-if ở mọi mức giá 0,70–1,00 (bước 0,01) để vẽ đường lãi và kéo thanh giá không phải gọi lại server."""
    return [dict(whatif(p, i/100), price=price_of(p["base_price"], i/100)) for i in range(70, 101)]


def product_svg(p: dict) -> str:
    col = PALETTE[p["category"] % len(PALETTE)]
    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{col}"/><stop offset="1" stop-color="{col}" stop-opacity=".72"/></linearGradient></defs>
<rect width="400" height="400" fill="url(#g)"/>
<path d="M200 96c-58 30-84 86-62 140 14 34 44 52 62 58 18-6 48-24 62-58 22-54-4-110-62-140z" fill="#fff" fill-opacity=".16"/>
<path d="M200 120v170" stroke="#fff" stroke-opacity=".35" stroke-width="5" stroke-linecap="round"/>
<text x="200" y="335" text-anchor="middle" font-family="Georgia,serif" font-size="30" fill="#fff">{cat_label(p['category'])}</text>
<text x="200" y="368" text-anchor="middle" font-family="Arial,sans-serif" font-size="17" fill="#fff" fill-opacity=".8">SP {p['product_id']} · CH {p['store_id']}</text>
</svg>"""


def price_of(base: int, ratio: float) -> int:
    return int(round(base*ratio/100.0)*100)


def to_ui(p: dict, state, rating: tuple[float, int] | None = None, days_left: int | None = None) -> dict:
    """Ghép dữ liệu thật FRN-50K + khuyến nghị V5 + trạng thái bán trên web thành Product của giao diện.
    Phần khách hàng thấy: tên, ảnh, quy cách minh họa (catalog.py); phần quản trị: mã FRN gốc và số liệu model."""
    cat = categories()[p["category"]]; st = p["stats"]; v5 = p["v5"]; d = p["display"]
    ratio = state.current_ratio if state else (st["last_discount"] or 1.0)
    stock = state.stock if state else int(round(v5["Q"]))
    sold = int(round(st["sales_90d"] or 0))
    if ratio <= 0.95:
        badge = f"-{round((1 - ratio) * 100)}%"
    elif p["id"] in model()["best_sellers"]:
        badge = "Bán chạy"
    elif 0 < stock <= 3:
        badge = "Sắp hết"
    else:
        badge = None
    return dict(
        id=p["id"], name=d["name"], category=d["category"], image=d["image"], unit=d["unit"], icon=d["icon"],
        base=p["base_price"], current=price_of(p["base_price"], ratio), stock=stock,
        status="Đang bán" if (state is None or state.active) else "Tạm ẩn",
        description=(f"{d['name']} tươi, nhập mới mỗi sáng và đóng gói ngay tại cửa hàng. "
                     f"Quy cách {d['unit'].lower()}. Bảo quản: {d['storage'].lower()}; ngon nhất trong {d['shelf_days']} ngày."),
        specs=[dict(label="Quy cách", value=d["unit"]), dict(label="Ngành hàng", value=d["category"]),
               dict(label="Bảo quản", value=d["storage"]), dict(label="Dùng ngon nhất", value=f"Trong {d['shelf_days']} ngày"),
               dict(label="Đã bán", value=f"{sold:,}".replace(",", "."))],
        rating=rating[0] if rating else None, reviewCount=rating[1] if rating else 0, badge=badge,
        ratio=round(ratio, 3), shelfDays=d["shelf_days"], daysLeft=days_left, sales90=st["sales_90d"], stockoutDays=st["stockout_days"],
        priceDataMissing=bool(p.get("price_missing", max(p["history"]["discount"]) <= 0.01)), sold=sold,
        frn=dict(category=p["category"], label=f"FRN nhóm {p['category']} | CH {p['store_id']} | SP {p['product_id']}"),
        v5=dict(v5, A_d=cat["A_d"], gamma=cat["gamma"], gamma_CI=cat["gamma_CI"], certified=cat["certified"],
                price=price_of(p["base_price"], v5["delta"])),
    )
