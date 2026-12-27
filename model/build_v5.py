"""Dựng model V5 trên dữ liệu bán thật FreshRetailNet-50K và ghi kết quả cho web.

    python -m model.build_v5 --out backend/app/data            # tự tải FRN-50K từ Hugging Face
    python -m model.build_v5 --cache data_cache --boot 50      # dùng file parquet đã tải sẵn

Đầu ra: backend/app/data/v5_model.json — tham số theo danh mục (γ CDL-H + CI, θ DML, A_d, chứng nhận),
danh sách sản phẩm (chuỗi cửa hàng × sản phẩm thật) kèm lịch sử 90 ngày và khuyến nghị giá/đặt hàng V5.
Mẫu 400 chuỗi lấy giống hệt notebook V4 (seed 42) để số khớp báo cáo.
"""
from __future__ import annotations

import argparse, hashlib, json, os, time, urllib.request
from datetime import datetime, timezone

import numpy as np
import pandas as pd
import pyarrow.parquet as pq

from . import v5_core as V, v51

PARQUET_URL = ("https://huggingface.co/datasets/Dingdong-Inc/FreshRetailNet-50K/"
               "resolve/refs%2Fconvert%2Fparquet/default/{}/0000.parquet")
KEYS = ["city_id", "store_id", "product_id"]
FLAT = ["city_id", "store_id", "first_category_id", "product_id", "dt", "discount",
        "holiday_flag", "activity_flag", "precpt", "avg_temperature"]
N_SERIES, SEED, N_TOP_CATS, PRODUCTS_PER_CAT = 400, 42, 6, 8


# ---------------------------------------------------------------- dữ liệu
def _parquet_path(cache, split):
    path = os.path.join(cache, f"frn_{split}.parquet")
    if not os.path.exists(path):
        os.makedirs(cache, exist_ok=True)
        print(f">> Tải FRN-50K/{split} từ Hugging Face ...", flush=True)
        urllib.request.urlretrieve(PARQUET_URL.format(split), path + ".part")
        os.replace(path + ".part", path)
    return path


def load_sample(cache, n_series=N_SERIES, seed=SEED):
    """Giống frn_data.load_real (V4) nhưng đọc theo row group để chạy được trên máy ít RAM."""
    files = [_parquet_path(cache, s) for s in ("train", "eval")]
    keys = pd.concat([pq.read_table(f, columns=KEYS + ["dt"]).to_pandas() for f in files], ignore_index=True)
    for c in KEYS:
        keys[c] = keys[c].astype(np.int64)
    cnt = keys.groupby(KEYS)["dt"].count().rename("n").reset_index()
    cnt = cnt[cnt["n"] >= cnt["n"].max() - 3]
    take = cnt.sample(min(n_series, len(cnt)), weights=cnt["n"], random_state=seed)[KEYS]
    want = set(map(tuple, take.values.tolist())); del keys
    parts = []
    for f in files:
        pf = pq.ParquetFile(f)
        for rg in range(pf.num_row_groups):
            t = pf.read_row_group(rg, columns=FLAT + ["hours_sale", "hours_stock_status"]).to_pandas()
            k = list(zip(t.city_id.astype(np.int64), t.store_id.astype(np.int64), t.product_id.astype(np.int64)))
            m = np.fromiter((x in want for x in k), bool, len(k))
            if m.any():
                parts.append(t[m])
    df = pd.concat(parts, ignore_index=True)
    for c in ["city_id", "store_id", "first_category_id", "product_id"]:
        df[c] = df[c].astype(np.int64)
    df["dt"] = pd.to_datetime(df["dt"])
    return df.sort_values(KEYS + ["dt"]).reset_index(drop=True)


# ---------------------------------------------------------------- tiện ích
def base_price(pid):
    """FRN-50K chỉ có tỉ lệ chiết khấu (δ), không có giá tiền. Giá niêm yết hiển thị là giá minh họa cố định
    theo mã sản phẩm (15.000–95.000 đ) — mọi khuyến nghị V5 tính theo δ nên không phụ thuộc mức giá này."""
    h = int(hashlib.sha1(str(pid).encode()).hexdigest()[:8], 16)
    return int(15000 + (h % 81)*1000)


def r(x, n=3):
    return None if x is None or not np.isfinite(x) else round(float(x), n)


# ---------------------------------------------------------------- dựng model
def build(cache, boot):
    T0 = time.time()
    df = load_sample(cache)
    df["sid"] = df.groupby(KEYS).ngroup().astype(int)
    dates = np.sort(df["dt"].unique()); didx = {d: i for i, d in enumerate(dates)}
    df["day"] = df["dt"].map(didx).astype(int)
    S, T = df["sid"].nunique(), len(dates)
    Yh = np.zeros((S, T, 24), np.float32); St = np.zeros((S, T, 24), np.int8)
    Yh[df.sid.values, df.day.values] = np.stack(df["hours_sale"].values).astype(np.float32)
    St[df.sid.values, df.day.values] = np.stack(df["hours_stock_status"].values).astype(np.int8)
    piv = lambda v: df.pivot_table(index="sid", columns="day", values=v).reindex(columns=range(T)).values.astype(float)
    meta_s = df.groupby("sid")[["city_id", "store_id", "product_id", "first_category_id"]].first()
    CAT = meta_s["first_category_id"].values.astype(int)
    DISC, HOL = piv("discount"), np.nan_to_num(piv("holiday_flag"))
    MISS = DISC <= v51.MISSING; DISC[MISS] = np.nan                     # δ = 0 là giá bị thiếu, không phải giảm 100%
    print(f">> bỏ {int(MISS.sum())} dòng có δ = 0 ({int(MISS.all(axis=1).sum())} chuỗi thiếu giá hoàn toàn)", flush=True)
    ACT, TEMP, PREC = np.nan_to_num(piv("activity_flag")), piv("avg_temperature"), np.nan_to_num(piv("precpt"))
    TEMP = np.where(np.isnan(TEMP), np.nanmean(TEMP), TEMP)
    DOW = np.array([pd.Timestamp(d).dayofweek for d in dates]); WEEKEND = (DOW >= 5).astype(int)
    OBS = Yh.sum(axis=2); SO_H = (St[:, :, 6:22] == 1).sum(axis=2)
    PHI = V.hourly_profiles(Yh, St); PHI_W = V.hourly_profiles_dow(Yh, St, PHI, DOW)
    LOST = (PHI_W[:, WEEKEND, :]*(St == 1)).sum(axis=2)
    print(f">> {S} chuỗi × {T} ngày, {len(df):,} dòng; ngày có hết hàng {np.mean(SO_H > 0):.1%} ({time.time()-T0:.0f}s)", flush=True)

    sid_f, t_f = [a.ravel() for a in np.meshgrid(np.arange(S), np.arange(T), indexing="ij")]
    ok = ~np.isnan(DISC[sid_f, t_f]); SV, TV = sid_f[ok], t_f[ok]
    LOGD = np.log(np.clip(DISC[SV, TV], 0.5, 1.0)); Y, LST, CV = OBS[SV, TV], LOST[SV, TV], CAT[SV]
    X = V.make_X(LOGD, HOL[SV, TV], DOW[TV])

    # M1 toàn bộ: cầu khôi phục D̂ cho từng dòng
    _, sl_all = np.unique(SV, return_inverse=True)
    CG = V.cdl_h(Y, LST, sl_all, X, S); DHAT = np.full((S, T), np.nan); DHAT[SV, TV] = CG["D_hat"]
    DHAT = np.where(MISS, OBS/np.clip(1 - LOST, .1, 1), DHAT)              # thiếu giá: khôi phục theo giờ hết hàng, không qua γ

    # Chọn nhóm theo mọi dòng, kể cả dòng thiếu giá, để danh sách nhóm giống V4/V5
    # M1 theo danh mục: γ (CDL-H) + CI bootstrap, γ naive
    top = pd.Series(CAT[sid_f[ok | MISS[sid_f, t_f]]]).value_counts().head(N_TOP_CATS).index.astype(int).tolist(); cats = []
    for c in top:
        m = CV == c; uq, sl = np.unique(SV[m], return_inverse=True)
        fit = V.cdl_h(Y[m], LST[m], sl, X[m], len(uq))
        g_naive = float(V.irls_poisson(X[m], Y[m], np.ones(m.sum()))[1])
        ci = V.boot_gamma(SV[m], Y[m], LST[m], X[m], B=boot)
        lam = fit["mu"]*fit["eps"][sl]; g = float(fit["beta"][1])
        A = float(np.mean(lam/np.clip(DISC[SV[m], TV[m]], 0.5, 1.0)**g))*50.0
        exc = float(np.mean((fit["D_hat"] - lam)**2 - lam)); size = float(np.clip(np.mean(lam)**2/max(exc, 1e-6), 1.0, 1e4))
        cats.append(dict(category=c, n_series=int(len(uq)), n_obs=int(m.sum()), gamma_naive=g_naive, gamma=g, gamma_CI=ci,
                         kappa=float(fit["kappa"]), world=dict(A=A, size=size)))
        print(f"   danh mục {c}: γ = {g:.2f} [{ci[0]:.2f}; {ci[1]:.2f}] ({time.time()-T0:.0f}s)", flush=True)

    # CT4–5 DML và CT7 A_d (LightGBM)
    import lightgbm as lgb
    from sklearn.model_selection import KFold
    def mdl(seed, obj="regression", alpha=None):
        kw = dict(objective=obj, n_estimators=300, learning_rate=0.05, num_leaves=31, min_child_samples=50, subsample=0.9,
                  subsample_freq=1, colsample_bytree=0.9, random_state=seed, verbose=-1)
        if alpha is not None:
            kw["alpha"] = alpha
        return lgb.LGBMRegressor(**kw)
    XE = pd.DataFrame(dict(sid=pd.Categorical(SV), cat=pd.Categorical(CV), dow=DOW[TV], holiday=HOL[SV, TV],
                           activity=ACT[SV, TV], temp=TEMP[SV, TV], prec=PREC[SV, TV]))
    D_E = CG["D_hat"]; YE = np.log(np.maximum(D_E, 0) + 0.10*pd.Series(D_E).groupby(SV).transform("mean").values + 1e-6)
    Yt, Tt = np.zeros(len(YE)), np.zeros(len(YE))
    for k, (tr, te) in enumerate(KFold(5, shuffle=True, random_state=SEED).split(XE)):
        Yt[te] = YE[te] - mdl(SEED + k).fit(XE.iloc[tr], YE[tr]).predict(XE.iloc[te])
        Tt[te] = LOGD[te] - mdl(SEED + 50 + k).fit(XE.iloc[tr], LOGD[tr]).predict(XE.iloc[te])
    def theta(m):
        den = (Tt[m]**2).sum(); th = (Tt[m]*Yt[m]).sum()/den; u = Yt[m] - th*Tt[m]
        s = pd.Series(Tt[m]*u).groupby(SV[m]).sum().values
        return float(th), float(np.sqrt((s*s).sum())/den)
    q_lo = mdl(SEED + 90, "quantile", 0.10).fit(XE, LOGD).predict(XE); q_hi = mdl(SEED + 91, "quantile", 0.90).fit(XE, LOGD).predict(XE)
    A_lo = np.clip(np.exp(np.minimum(q_lo, q_hi)), 0.70, 1.0); A_hi = np.clip(np.exp(np.maximum(q_lo, q_hi)), 0.70, 1.0)
    th_all, se_all = theta(np.ones(len(Yt), bool))
    print(f">> DML + A_d xong, θ chung = {th_all:.3f} ± {se_all:.3f} ({time.time()-T0:.0f}s)", flush=True)

    # CT10–13 chứng nhận theo danh mục + quyết định giá V5
    for cd in cats:
        m = CV == cd["category"]; th, se = theta(m)
        cd["theta_DML"], cd["theta_DML_CI"] = th, [th - 1.96*se, th + 1.96*se]
        cd["dml_agrees"] = bool(th - 1.96*se <= cd["gamma_CI"][1] and th + 1.96*se >= cd["gamma_CI"][0])
        cd["A_d"] = [float(np.median(A_lo[m])), float(np.median(A_hi[m]))]
        cert, ok_c = V.certify_category(cd["world"]["A"], cd["gamma"], cd["world"]["size"])
        cd["certificate"], cd["certified"] = cert, ok_c
        cd["delta_V4"] = V.lerner_delta(cd["gamma"])
        cd["delta_V5"] = float(np.clip(cd["delta_V4"], *cd["A_d"])) if ok_c else 1.0
        cd["mode"] = "hoc" if ok_c else "gia_co_dinh"
        cd["delta_DML"] = float(np.clip(V.lerner_delta(th), *cd["A_d"]))
        cd["direction"] = ("GIẢM giá" if abs(cd["gamma_CI"][1])*V.K_COST > 1 else
                           "TĂNG giá" if abs(cd["gamma_CI"][0])*V.K_COST < 1 else "chưa kết luận")
        print(f"   danh mục {cd['category']}: A_d = [{cd['A_d'][0]:.2f}; {cd['A_d'][1]:.2f}], "
              f"chứng nhận = {ok_c}, δ*_V5 = {cd['delta_V5']:.2f} ({time.time()-T0:.0f}s)", flush=True)

    # V5.1: độ dao động từ dữ liệu, chính sách kẹp A_d, seed chứng nhận riêng, kiểm tra độ nhạy
    cv = {cd["category"]: float(np.nanmedian([v51.residual_cv(OBS[s], np.nan_to_num(DISC[s]), SO_H[s] > 0, cd["gamma"], int(DOW[0]))
                                              for s in range(S) if CAT[s] == cd["category"]])) for cd in cats}
    v51.recertify(cats, cv)
    for cd in cats:
        print(f"   V5.1 danh mục {cd['category']}: cv = {cd['noise_cv']:.2f}, chứng nhận = {cd['certified']}, δ* = {cd['delta_V5']:.2f}", flush=True)

    # Sản phẩm hiển thị: mỗi danh mục lấy các chuỗi bán nhiều nhất
    cat_of = {cd["category"]: cd for cd in cats}; products = []
    for cd in cats:
        sids = [s for s in range(S) if CAT[s] == cd["category"]]
        sids = sorted(sids, key=lambda s: -np.nansum(OBS[s]))[:PRODUCTS_PER_CAT]
        for s in sids:
            ms = meta_s.iloc[s]; disc = np.nan_to_num(DISC[s], nan=1.0); cens = SO_H[s] > 0
            g, dstar = cd["gamma"], cd["delta_V5"]
            Q, cr = V.pnkm_order(OBS[s], disc, cens, g, dstar)
            last = slice(T - 28, T); dh = np.nan_to_num(DHAT[s], nan=0.0)
            A_p = float(np.mean(dh[last])/max(np.mean(np.clip(disc[last], 0.5, 1)**g), 1e-9))
            mu = A_p*dstar**g
            pid = f"FRN-{int(ms.city_id)}-{int(ms.store_id)}-{int(ms.product_id)}"
            products.append(dict(
                id=pid, sid=int(s), city_id=int(ms.city_id), store_id=int(ms.store_id), product_id=int(ms.product_id),
                price_missing=bool(MISS[s].mean() > .5), category=cd["category"], base_price=base_price(int(ms.product_id)),
                history=dict(sales=[r(x, 2) for x in OBS[s]], demand=[r(x, 2) for x in dh], discount=[r(x, 3) for x in disc],
                             stockout_hours=[int(x) for x in SO_H[s]]),
                stats=dict(sales_90d=r(np.sum(OBS[s]), 1), stockout_days=int(cens.sum()),
                           lost_demand_90d=r(np.sum(dh) - np.sum(OBS[s]), 1), last_discount=r(disc[-1]),
                           A_hat=r(A_p, 3)),
                v5=dict(delta=r(dstar), mode=cd["mode"], Q=r(Q, 1), critical_ratio=r(cr), expected_demand=r(mu, 2),
                        expected_profit_rel=r(dstar*min(mu, Q) - V.K_COST*Q, 2))))
    daily = dict(sales=[r(x, 1) for x in np.nansum(OBS, axis=0)], demand=[r(x, 1) for x in np.nansum(DHAT, axis=0)],
                 stockout_share=[r(x) for x in (SO_H > 0).mean(axis=0)], mean_discount=[r(x) for x in np.nanmean(DISC, axis=0)])
    return dict(
        meta=dict(version="V5.1", cert_seeds=[v51.CERT_SEEDS[0], v51.CERT_SEEDS[-1]], noise_source=f"{S} chuỗi", n_price_missing=int(MISS.sum()), built_at=datetime.now(timezone.utc).isoformat(timespec="seconds"),
                  source="FreshRetailNet-50K (Dingdong-Inc, Hugging Face) — train + eval", synthetic=False,
                  n_series=int(S), n_days=int(T), n_rows=int(len(df)), date_from=str(pd.Timestamp(dates[0]).date()),
                  date_to=str(pd.Timestamp(dates[-1]).date()), dates=[str(pd.Timestamp(d).date()) for d in dates],
                  k_cost=V.K_COST, alpha=V.ALPHA, boot_B=boot, tune_seeds=[V.TUNE_SEEDS[0], V.TUNE_SEEDS[-1]],
                  theta_DML_all=[th_all, se_all], stockout_day_share=float(np.mean(SO_H > 0)),
                  price_note="FRN-50K chỉ có tỉ lệ giá δ (giá bán / giá niêm yết); giá niêm yết bằng tiền là giá minh họa.",
                  runtime_s=round(time.time() - T0, 1)),
        categories=cats, products=products, daily=daily)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache", default="data_cache")
    ap.add_argument("--out", default=os.path.join("backend", "app", "data"))
    ap.add_argument("--boot", type=int, default=50)
    a = ap.parse_args()
    res = build(a.cache, a.boot)
    os.makedirs(a.out, exist_ok=True); path = os.path.join(a.out, "v5_model.json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(res, f, ensure_ascii=False, separators=(",", ":"), default=float)
    print(f">> Đã ghi {path} ({os.path.getsize(path)/1024:.0f} KB), {len(res['products'])} sản phẩm, "
          f"{len(res['categories'])} danh mục — {res['meta']['runtime_s']}s")


if __name__ == "__main__":
    main()
