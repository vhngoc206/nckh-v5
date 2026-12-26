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
        return json.load(f)


def categories() -> dict[int, dict]:
    m = model()
    return {c["category"]: c for c in m["categories"]} if m else {}


def cat_label(c: int) -> str:
    return f"Nhóm hàng {c}"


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


def whatif(p: dict, delta: float) -> dict:
    """Với mức giá δ bất kỳ: lượng đặt PN-KM, cầu kỳ vọng Â·δ^γ và lợi nhuận kỳ vọng tương đối (đơn vị giá niêm yết)."""
    m = model(); cat = categories()[p["category"]]; g, k = cat["gamma"], m["meta"]["k_cost"]
    h = p["history"]; s = np.array(h["sales"], float); d = np.clip(np.array(h["discount"], float), 0.5, 1.0)
    c = np.array(h["stockout_hours"]) > 0
    cr = float(np.clip((delta - k)/delta, 0.01, 0.99)); sc = d**g; u = s/sc
    Q = km_quantile(u[~c], u[c], cr)*delta**g
    Q = float(max(min(Q, Q_CAP[0]*s.max() + Q_CAP[1]), 1.0))
    mu = p["stats"]["A_hat"]*delta**g
    return dict(delta=round(delta, 3), Q=round(Q, 1), critical_ratio=round(cr, 3), expected_demand=round(mu, 2),
                expected_profit_rel=round(delta*min(mu, Q) - k*Q, 2),
                inside_A_d=bool(cat["A_d"][0] - 1e-9 <= delta <= cat["A_d"][1] + 1e-9))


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


def to_ui(p: dict, state, rating: tuple[float, int] | None = None) -> dict:
    """Ghép dữ liệu thật FRN-50K + khuyến nghị V5 + trạng thái bán trên web thành Product của giao diện."""
    cat = categories()[p["category"]]; st = p["stats"]; v5 = p["v5"]
    ratio = state.current_ratio if state else (st["last_discount"] or 1.0)
    stock = state.stock if state else int(round(v5["Q"]))
    badge = "Giảm giá" if ratio < 0.995 else ("Hết hàng thường xuyên" if st["stockout_days"] >= 30 else None)
    return dict(
        id=p["id"], name=f"{cat_label(p['category'])} · SP {p['product_id']} · CH {p['store_id']}",
        category=cat_label(p["category"]), image=f"/api/img/{p['id']}.svg",
        base=p["base_price"], current=price_of(p["base_price"], ratio), stock=stock,
        status="Đang bán" if (state is None or state.active) else "Tạm ẩn",
        description=(f"Chuỗi thật trong FreshRetailNet-50K: thành phố {p['city_id']}, cửa hàng {p['store_id']}, "
                     f"mã sản phẩm {p['product_id']}. 97 ngày (28/03–02/07/2024) bán {st['sales_90d']:.0f} đơn vị, "
                     f"hết hàng {st['stockout_days']} ngày; model V5 ước tính cầu bị mất ≈ {st['lost_demand_90d']:.0f} đơn vị."),
        specs=[dict(label="Nguồn dữ liệu", value="FreshRetailNet-50K (dữ liệu bán thật)"),
               dict(label="Cửa hàng", value=f"Thành phố {p['city_id']} · cửa hàng {p['store_id']}"),
               dict(label="Bán 97 ngày", value=f"{st['sales_90d']:.0f} đơn vị"),
               dict(label="Ngày hết hàng", value=f"{st['stockout_days']} ngày"),
               dict(label="Độ co giãn γ (nhóm)", value=f"{cat['gamma']:.2f} [{cat['gamma_CI'][0]:.2f}; {cat['gamma_CI'][1]:.2f}]")],
        rating=rating[0] if rating else None, reviewCount=rating[1] if rating else 0, badge=badge,
        ratio=round(ratio, 3), sales90=st["sales_90d"], stockoutDays=st["stockout_days"],
        v5=dict(v5, A_d=cat["A_d"], gamma=cat["gamma"], gamma_CI=cat["gamma_CI"], certified=cat["certified"],
                price=price_of(p["base_price"], v5["delta"])),
    )
