"""Giá cho hàng đang có trong kho, theo số phần còn lại, số ngày còn hạn và thứ trong tuần.

Quy hoạch động lùi: V_t(s) = max_δ Σ_d P(d | δ, thứ)·[δ·min(s, d) + V_{t+1}(s − min(s, d))],  V_T(s) = −h·s.
Tiền vốn đã bỏ ra nên không tính lại; h = chi phí hủy một phần (tỉ lệ giá niêm yết, giả định 10%).
γ thận trọng = đầu CI 95% gần 0 nhất: chỉ giảm giá khi khách ít nhạy nhất trong khoảng tin cậy mà vẫn có lợi.
P(d) lấy từ 97 ngày cầu khôi phục của chính sản phẩm, không giả định phân phối.
"""
from __future__ import annotations

from datetime import date

import numpy as np

from . import v5

H_WASTE = 0.10
GRID = np.round(np.arange(0.70, 1.0001, 0.01), 2)
MAX_STOCK, MAX_DAYS = 60, 14


def _demand(p: dict):
    """Cầu chuẩn hóa về giá gốc theo ngày và hệ số từng thứ (co về 1 với 4 tuần giả)."""
    cat = v5.categories()[p["category"]]; h = p["history"]
    u = np.array(h["demand"], float)/v5.ratios(h)**cat["gamma"]
    d0 = date.fromisoformat(v5.model()["meta"]["dates"][0]).weekday(); w = (np.arange(len(u)) + d0) % 7
    m = max(u.mean(), 1e-6); f = np.array([(u[w == k].sum()/m + 4)/((w == k).sum() + 4) for k in range(7)])
    return u/f[w], f


def _pmf(u, scale, cap):
    """Cầu nguyên: mỗi giá trị lẻ chia cho hai số nguyên kề nhau (2,3 → 70% là 2, 30% là 3)."""
    x = np.minimum(u*scale, cap); lo = np.floor(x).astype(int); fr = x - lo
    out = np.bincount(lo, 1 - fr, cap + 2)[:cap + 2] + np.bincount(lo + 1, fr, cap + 2)[:cap + 2]
    out[cap] += out[cap + 1]
    return out[:cap + 1]/len(x)


def _tables(p, stock, days, weekday, g_true=None):
    """R[t, i, s] thưởng kỳ vọng và phân phối bán, cho mọi giá."""
    cat = v5.categories()[p["category"]]; g = cat["gamma_CI"][1] if g_true is None else g_true
    u, f = _demand(p); P = np.zeros((days, len(GRID), stock + 1))
    for t in range(days):
        for i, d in enumerate(GRID):
            P[t, i] = _pmf(u, d**g*f[(weekday + t) % 7], stock)
    return P


def _step(P, V1, s, d):
    """Giá trị kỳ vọng khi còn s phần, bán giá d, phân phối cầu P (đã gộp ở cap ≥ s)."""
    q = P[:s + 1].copy(); q[s] = P[s:].sum(); n = np.arange(s + 1)
    return float((q*(d*n + V1[s - n])).sum()), q


def _evaluate(P, stock, days, rule):
    """Doanh thu, số phần bỏ và giá từng ngày của một quy tắc giá rule(t, s) → chỉ số giá."""
    dist = np.zeros(stock + 1); dist[stock] = 1.0; rev, path = 0.0, []
    for t in range(days):
        new = np.zeros(stock + 1); sold = pr = 0.0
        for s in range(stock + 1):
            if dist[s] < 1e-12:
                continue
            i = rule(t, s); q = P[t, i][:s + 1].copy(); q[s] = P[t, i][s:].sum(); n = np.arange(s + 1)
            new[s - n] += dist[s]*q; k = float((q*n).sum()); sold += dist[s]*k; rev += dist[s]*GRID[i]*k; pr += dist[s]*GRID[i]*(s > 0)
        live = 1 - dist[0]; path.append(dict(price=pr/live if live > 1e-9 else 1.0, sold=sold, left=float((np.arange(stock + 1)*new).sum())))
        dist = new
    return rev, path


def plan(p: dict, stock: int, days: int, weekday: int) -> dict:
    stock, days = int(np.clip(stock, 1, MAX_STOCK)), int(np.clip(days, 1, MAX_DAYS)); P = _tables(p, stock, days, weekday)
    V = -H_WASTE*np.arange(stock + 1.0); pol = np.zeros((days, stock + 1), int)
    for t in reversed(range(days)):
        new = np.zeros(stock + 1)
        for s in range(1, stock + 1):
            val = np.array([_step(P[t, i], V, s, d)[0] for i, d in enumerate(GRID)])
            best = val.max(); pol[t, s] = i = int(np.where(val >= best - 1e-3)[0].max()); new[s] = val[i]    # hòa thì chọn giá cao hơn
        V = new
    rev, path = _evaluate(P, stock, days, lambda t, s: pol[t, s]); full = len(GRID) - 1
    rev0, path0 = _evaluate(P, stock, days, lambda t, s: full)
    cat = v5.categories()[p["category"]]; now = float(GRID[pol[0, stock]])
    return dict(stock=stock, days=days, delta=now, price=v5.price_of(p["base_price"], now),
                inside_A_d=bool(now >= cat["A_d"][0] - .005), gamma_used=cat["gamma_CI"][1], waste_cost=H_WASTE,
                path=[dict(day=t, weekday=(weekday + t) % 7, price=v5.price_of(p["base_price"], x["price"]), delta=round(x["price"], 3),
                           sold=round(x["sold"], 2), left=round(x["left"], 2)) for t, x in enumerate(path)],
                revenue=round(rev*p["base_price"]), revenue_list=round(rev0*p["base_price"]),
                waste=round(path[-1]["left"], 2), waste_list=round(path0[-1]["left"], 2))
