"""Học lại độ nhạy giá γ từ đơn hàng trên web, theo nhóm hàng.

Tiên nghiệm: γ ~ N(γ V5, se²) từ dữ liệu FRN-50K. Mỗi dòng đơn ở mức giá δ_j có cường độ a·E_j·δ_j^γ, với E_j = Σ ngày bán × cầu ngày.
Điều kiện hóa theo tổng số dòng đơn thì a (web đông hay vắng khách) biến mất, chỉ còn phân phối đa thức theo γ.
Chỉ là đề xuất: chưa đủ dữ liệu thì không đổi gì, đủ rồi vẫn phải chứng nhận an toàn lại trước khi dùng.
"""
from __future__ import annotations

from collections import defaultdict
from datetime import timezone

import numpy as np

from . import v5
from .db import Order, PriceChange, User, now

MIN_LINES, MIN_SHARE = 30, 0.10
G = np.round(np.arange(-6.0, -0.299, 0.02), 2)


def _utc(t):
    return t if t.tzinfo else t.replace(tzinfo=timezone.utc)


def summary(db) -> list[dict]:
    m = v5.model(); P = {p["id"]: p for p in m["products"]}; end = now()
    first = db.query(User.created_at).order_by(User.created_at).first(); start = _utc(first[0]) if first else end
    ch = defaultdict(list)
    for c in db.query(PriceChange).order_by(PriceChange.id):
        if c.product_id in P:
            ch[c.product_id].append(c)
    expo, lines, units = (defaultdict(lambda: defaultdict(float)) for _ in range(3))
    for pid, p in P.items():
        cat = v5.categories()[p["category"]]; t0, r = start, ch[pid][0].old_ratio if ch[pid] else (p["stats"]["last_discount"] or 1.0)
        base = float((np.array(p["history"]["demand"], float)/v5.ratios(p["history"])**cat["gamma"]).mean())
        for c in [*ch[pid], None]:
            t1 = max(_utc(c.created_at), t0) if c else end
            expo[p["category"]][round(r, 2)] += (t1 - t0).total_seconds()/86400*base
            if c:
                t0, r = t1, c.new_ratio
    for o in db.query(Order).filter(Order.status != "Đã hủy"):
        for it in o.items:
            p = P.get(it["product"]["id"])
            if p:
                k = round(it["product"]["current"]/max(it["product"]["base"], 1), 2)
                lines[p["category"]][k] += 1; units[p["category"]][k] += it["quantity"]
    out = []
    for c in m["categories"]:
        k = c["category"]; ks = sorted(set(expo[k]) | set(lines[k])); E = np.array([expo[k][x] for x in ks]); N = np.array([lines[k][x] for x in ks])
        se = (c["gamma_CI"][1] - c["gamma_CI"][0])/3.92; lp = -.5*((G - c["gamma"])/se)**2; use = E > 0
        if N[use].sum() and use.sum() > 1:
            d = np.log(np.clip(np.array(ks)[use], .3, 1.5)); w = np.log(E[use]) + np.outer(G, d); w -= np.logaddexp.reduce(w, axis=1)[:, None]; lp = lp + w @ N[use]
        q = np.exp(lp - lp.max()); q /= q.sum(); cdf = q.cumsum(); mean = float((q*G).sum())
        share = E/max(E.sum(), 1e-9); levels = int((share >= MIN_SHARE).sum()); n = int(N.sum()); ready = n >= MIN_LINES and levels >= 2
        d_new = float(np.clip(np.clip(mean*.5/(1 + mean), .7, 1) if mean < -1 else 1.0, *c["A_d"])) if c["certified"] else 1.0
        out.append(dict(category=k, label=v5.cat_label(k), lines=n, units=int(sum(units[k].values())), need=MIN_LINES, levels=levels, ready=ready,
                        prior=round(c["gamma"], 2), prior_CI=[round(x, 2) for x in c["gamma_CI"]], post=round(mean, 2),
                        post_CI=[float(G[np.searchsorted(cdf, .025)]), float(G[np.searchsorted(cdf, .975)])], delta_now=c["delta_V5"], delta_new=round(d_new, 3)))
    return out
