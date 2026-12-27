"""V5.1 — sửa bước chứng nhận của V5 (không đổi công thức CDL-H, Lerner, PN-KM).

Khác V5:
  1. Độ dao động của cầu trong mô phỏng lấy từ dữ liệu (cv phần dư của từng chuỗi) thay vì gần Poisson (size = 10.000).
  2. Chứng nhận đúng chính sách được dùng thật: giá bị kẹp trong A_d, không phải [0,70; 1].
  3. Seed chứng nhận 42300–42329, tách khỏi seed tune 42200–42229 đã dùng để chọn núm.
  4. δ = 0 trong dữ liệu gốc là giá bị thiếu: bỏ khỏi ước lượng γ, coi như giá gốc khi tính Q.
  5. Kiểm tra độ nhạy: thay γ bằng θ DML, giá vốn k = 0,4 và 0,6. Chỉ báo cáo, không dùng để chọn.

    python -m model.v51 backend/app/data/v5_model.json      # chứng nhận lại từ file kết quả có sẵn
"""
from __future__ import annotations

import json, os, sys
import multiprocessing as mp

import numpy as np

from . import v5_core as V

CERT_SEEDS = list(range(42300, 42330))
MISSING = 0.01


def residual_cv(sales, discount, censored, gamma, dow0=3):
    """cv của cầu sau khi bỏ ảnh hưởng giá, xu hướng 15 ngày và thứ; chỉ dùng ngày không hết hàng.
    dow0: thứ của ngày đầu (28/03/2024 là thứ Năm = 3)."""
    s = np.asarray(sales, float); d = np.asarray(discount, float); ok = ~np.asarray(censored, bool) & (d > MISSING) & (s > 0)
    if ok.sum() < 21:
        return np.nan
    u = np.where(ok, s/np.clip(d, .5, 1)**gamma, np.nan); n = len(u)
    base = np.array([np.nanmean(u[max(0, t-7):t+8]) if np.isfinite(u[max(0, t-7):t+8]).any() else np.nan for t in range(n)])
    r = u/base; w = (np.arange(n) + dow0) % 7
    f = np.array([np.nanmean(r[w == k]) if np.isfinite(r[w == k]).any() else 1.0 for k in range(7)])
    e = (r/f[w])[ok]; e = e[np.isfinite(e)]
    return float(e.std(ddof=1)) if len(e) > 10 else np.nan


def size_from_cv(cv, A):
    """NB size để tổng dao động (Poisson + phần vượt) bằng cv quan sát được."""
    return float(np.clip(1/max(cv**2 - 1/A, 1e-4), 1.0, 1e4))


def _job(a):
    A, g, size, lo, hi, k = a
    old = V.DELTA_MIN, V.DELTA_MAX, V.K_COST, V.lerner_delta.__defaults__, V.critical_ratio.__defaults__
    V.DELTA_MIN, V.DELTA_MAX, V.K_COST = lo, hi, k; V.lerner_delta.__defaults__ = (k,); V.critical_ratio.__defaults__ = (k,)
    try:
        cert, ok = V.certify_category(A, g, size, CERT_SEEDS)
    finally:
        V.DELTA_MIN, V.DELTA_MAX, V.K_COST, V.lerner_delta.__defaults__, V.critical_ratio.__defaults__ = old
    return cert, ok


def recertify(cats, cv_of, jobs=2):
    """cats: danh sách danh mục (dict như trong v5_model.json); cv_of: {mã danh mục: cv}. Sửa tại chỗ."""
    tasks, tag = [], []
    for c in cats:
        c.setdefault("v5_goc", dict(certified=c["certified"], certificate=c["certificate"], delta=c["delta_V5"], size=c["world"]["size"]))
        A, cv = c["world"]["A"], cv_of[c["category"]]; size = size_from_cv(cv, A); lo, hi = c["A_d"]
        c["noise_cv"], c["world"]["size"] = cv, size
        for name, g, k in (("main", c["gamma"], V.K_COST), ("dml", c["theta_DML"], V.K_COST), ("k40", c["gamma"], .4), ("k60", c["gamma"], .6)):
            tasks.append((A, g, size, lo, hi, k)); tag.append((c["category"], name))
    for v in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):      # tiến trình con chỉ dùng 1 luồng
        os.environ[v] = "1"
    with mp.get_context("spawn").Pool(jobs) as p:        # spawn: fork sau khi LightGBM đã mở luồng OpenMP dễ bị treo
        res = dict(zip(tag, p.map(_job, tasks, chunksize=1)))
    for c in cats:
        cert, ok = res[(c["category"], "main")]
        c["certificate"], c["certified"], c["mode"] = cert, ok, "hoc" if ok else "gia_co_dinh"
        c["delta_V5"] = float(np.clip(c["delta_V4"], *c["A_d"])) if ok else 1.0
        c["sensitivity"] = [dict(case=n, certified=res[(c["category"], n)][1],
                                 worst=min(w["profit_v5"]/w["profit_fixed"] - 1 for w in res[(c["category"], n)][0]))
                            for n in ("dml", "k40", "k60")]
    return cats


def refresh_products(m):
    """Tính lại δ, Q cho sản phẩm theo chứng nhận mới; δ = 0 coi như giá gốc."""
    cat = {c["category"]: c for c in m["categories"]}
    for p in m["products"]:
        c, h = cat[p["category"]], p["history"]; d = np.array(h["discount"], float); bad = d <= MISSING
        p["price_missing"] = bool(bad.mean() > .5); d = np.where(bad, 1.0, d)
        cens = np.array(h["stockout_hours"]) > 0; g, ds = c["gamma"], c["delta_V5"]
        Q, cr = V.pnkm_order(h["sales"], d, cens, g, ds)
        A_p = float(np.mean(np.array(h["demand"][-28:], float))/np.mean(np.clip(d[-28:], .5, 1)**g))
        mu = A_p*ds**g
        p["v5"] = dict(delta=round(ds, 3), mode=c["mode"], Q=round(Q, 1), critical_ratio=round(cr, 3), expected_demand=round(mu, 2),
                       expected_profit_rel=round(ds*min(mu, Q) - V.K_COST*Q, 2))
    return m


def main(path):
    m = json.load(open(path, encoding="utf-8")); cv = {}
    for c in m["categories"]:
        x = [residual_cv(p["history"]["sales"], p["history"]["discount"], np.array(p["history"]["stockout_hours"]) > 0, c["gamma"])
             for p in m["products"] if p["category"] == c["category"]]
        cv[c["category"]] = float(np.nanmedian(x))
    recertify(m["categories"], cv); refresh_products(m)
    m["meta"].update(version="V5.1", cert_seeds=[CERT_SEEDS[0], CERT_SEEDS[-1]], noise_source="48 chuỗi trên web")
    json.dump(m, open(path, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"), default=float)
    for c in m["categories"]:
        print(c["category"], f"cv={c['noise_cv']:.3f} size={c['world']['size']:.0f}", "đạt" if c["certified"] else "không", c["delta_V5"],
              [f"{w['world']} {100*(w['profit_v5']/w['profit_fixed']-1):+.1f}% p={w['p_holm']:.2g}" for w in c["certificate"]],
              [(s["case"], s["certified"], f"{100*s['worst']:+.1f}%") for s in c["sensitivity"]], flush=True)


if __name__ == "__main__":
    main(sys.argv[1])
