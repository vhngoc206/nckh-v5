"""Model V5 — các hàm lõi, tách từ notebook V4 (frn_v4_model.py) + Phần E/F/G.

V5 = V4-G (CDL-H → G-AW → PN-KM) + núm đã tune (AW_CANDS = {toàn bộ lịch sử})
     + tập giá được phép A_d (CT7) + kiểm tra γ bằng DML (CT4–5)
     + chứng nhận an toàn Newey–West / empirical likelihood + Holm (CT10–13).
File này chỉ chứa hàm thuần (không đọc dữ liệu), để build_v5.py và backend dùng chung.
"""
from __future__ import annotations

import numpy as np
from numpy.random import default_rng
from scipy.optimize import brentq, minimize, minimize_scalar
from scipy.stats import chi2, nbinom

# ---- Núm V5 (giữ mặc định V4, trừ AW_CANDS do Phần F kết luận "ĐỔI") ----
K_COST = 0.50                    # chi phí đơn vị / giá niêm yết
DISC_GRID = np.round(np.arange(0.70, 1.0001, 0.01), 2)
DELTA_MIN, DELTA_MAX = 0.70, 1.00
G_BOUNDS = (-6.0, -0.3)          # miền γ hợp lý
Q_CAP = (2.0, 5.0)               # Q ≤ 2·max(bán đã thấy) + 5
BLOCK, PILOT, DEAD_ZONE, T_SIM = 7, 10, 0.011, 90
KD = 2.0                         # CDL-H: κ_d (frailty ngày), chọn ở M1-tune
ALPHA = 0.05
TUNE_SEEDS = list(range(42200, 42230))


# =====================================================================
# M1 — CDL-H: khôi phục cầu bị che bởi hết hàng
# =====================================================================
def hourly_profiles(Yh, St, min_hours=20):
    avail = (St == 0).astype(np.float32); num = (Yh*avail).sum(axis=1)
    den = num.sum(axis=1, keepdims=True)
    phi = np.divide(num, np.maximum(den, 1e-6), out=np.zeros_like(num), where=den > 0)
    glob = num.sum(axis=0)/max(num.sum(), 1e-6)
    bad = (den[:, 0] <= 0) | (avail.sum(axis=(1, 2)) < min_hours); phi[bad] = glob
    return phi


def hourly_profiles_dow(Yh, St, phi, dow, a=30.0):
    """Profile giờ riêng ngày thường / cuối tuần, co về profile chuỗi (shrinkage a giờ-đơn-vị giả)."""
    S = Yh.shape[0]; avail = (St == 0).astype(np.float32); out = np.zeros((S, 2, 24), np.float32)
    for w, msk in enumerate((dow < 5, dow >= 5)):
        num = (Yh[:, msk]*avail[:, msk]).sum(axis=1)
        out[:, w] = (num + a*phi)/np.maximum(num.sum(axis=1, keepdims=True) + a, 1e-6)
    return out


def irls_poisson(X, y, w, max_iter=100, tol=1e-11):
    p = X.shape[1]; beta = np.zeros(p); beta[0] = np.log(max(y.mean(), 1e-6)); eye = np.eye(p)*1e-12
    for _ in range(max_iter):
        mu = np.exp(np.clip(X @ beta, -30, 30)); g = X.T @ (w*(y - mu)); H = (X.T*(w*mu)) @ X
        try:
            step = np.linalg.solve(H + eye, g)
        except np.linalg.LinAlgError:
            step = np.linalg.lstsq(H + eye, g, rcond=None)[0]
        beta = beta + step
        if np.max(np.abs(step)) < tol:
            break
    return beta


def eb_kappa(Sy, M):
    if len(Sy) < 3:
        return 5.0
    def nll(logk):
        k = np.exp(logk); p = k/(k + np.maximum(M, 1e-9)); ll = nbinom.logpmf(np.round(Sy), k, p)
        return -np.sum(np.where(np.isfinite(ll), ll, -1e9))
    grid = np.linspace(np.log(0.3), np.log(200), 40); vals = np.array([nll(g) for g in grid])
    i = int(np.argmin(vals)); lo, hi = grid[max(i-1, 0)], grid[min(i+1, len(grid)-1)]
    r = minimize_scalar(nll, bounds=(lo, hi), method="bounded")
    return float(np.clip(np.exp(r.x) if r.fun <= vals[i] else np.exp(grid[i]), 0.3, 500))


def make_X(logd, holiday, dow):
    D = (dow[:, None] == np.arange(1, 7)).astype(float)
    return np.column_stack([np.ones(len(logd)), logd, holiday, D])


def cdl_h(Y, lost, sid, X, n_series, kappa=5.0, max_iter=40, tol=5e-4, kd=KD):
    """CDL-H: frailty chuỗi ε_s ~ Gamma(κ) và frailty ngày Λ_st ~ Gamma(κ_d, κ_d/m).
    E-step: D̂ = Y + ℓ·(κ_d + Y)/(κ_d/m + 1 − ℓ). Hệ số beta[1] là γ (độ co giãn theo log δ)."""
    eps = np.ones(n_series); D_hat = Y/np.clip(1.0 - lost, 0.10, 1.0)
    for _ in range(max_iter):
        beta = irls_poisson(X, D_hat/eps[sid], eps[sid]); mu = np.exp(np.clip(X @ beta, -30, 30))
        Mser = np.bincount(sid, weights=mu*(1.0 - lost), minlength=n_series)
        Sy = np.round(np.bincount(sid, weights=Y, minlength=n_series))
        eps = (kappa + Sy)/(kappa + np.maximum(Mser, 1e-9)); kappa = eb_kappa(Sy, Mser)
        m = mu*eps[sid]
        D_new = Y + lost*(kd + Y)/(kd/np.maximum(m, 1e-9) + np.clip(1.0 - lost, 0.02, 1.0))
        rel = np.max(np.abs(D_new - D_hat))/max(D_hat.mean(), 1e-9); D_hat = D_new
        if rel < tol:
            break
    return dict(beta=beta, mu=mu, eps=eps, kappa=kappa, D_hat=D_hat)


def boot_gamma(sids, Y, lost, X, B=50):
    """CI 95% của γ bằng bootstrap cụm theo chuỗi (giống V4)."""
    idx = {s: np.where(sids == s)[0] for s in np.unique(sids)}; series = np.array(sorted(idx)); gs = []
    for b in range(B):
        pick = default_rng(9000 + b).choice(series, size=len(series), replace=True)
        rows = np.concatenate([idx[s] for s in pick])
        src = np.repeat(np.arange(len(pick)), [len(idx[s]) for s in pick])
        gs.append(cdl_h(Y[rows], lost[rows], src, X[rows], len(pick), max_iter=15, tol=1e-3)["beta"][1])
    return [float(x) for x in np.percentile(gs, [2.5, 97.5])]


# =====================================================================
# M2 — giá Lerner, M3 — PN-KM đặt hàng
# =====================================================================
def lerner_delta(g, k=K_COST):
    return float(np.clip(g*k/(1.0 + g) if g < -1.0 else 1.0, DELTA_MIN, DELTA_MAX))


def critical_ratio(delta, k=K_COST):
    return float(np.clip((delta - k)/delta, 0.01, 0.99))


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


def pnkm_order(sales, disc, censored, gamma, delta, k=K_COST, window=None):
    """PN-KM: u = s/δ^γ (cầu chuẩn hóa về giá niêm yết), KM có kiểm duyệt ở ngày hết hàng,
    Q = δ^γ · F̂⁻¹(cr), cr = (δ − k)/δ, kẹp Q ≤ 2·max(bán) + 5."""
    s = np.asarray(sales, float); d = np.clip(np.asarray(disc, float), 0.5, 1.0); c = np.asarray(censored, bool)
    if window:
        s, d, c = s[-window:], d[-window:], c[-window:]
    sc = d**gamma; u = s/sc; cr = critical_ratio(delta, k)
    q = km_quantile(u[~c], u[c], cr)*delta**gamma
    q = min(q, Q_CAP[0]*s.max() + Q_CAP[1]) if len(s) else q
    return float(max(q, 1.0)), cr


# =====================================================================
# Mô phỏng chính sách (để chứng nhận) — G-AW + PN-KM với núm V5 so với giá cố định
# =====================================================================
def _nb(mu, size):
    mu = np.asarray(mu, float); return np.full_like(mu, size), size/(size + mu)


def nll_censored(theta, d_h, s_h, c_h, q_h, size):
    A, g = np.exp(theta[0]), theta[1]; n, p = _nb(np.maximum(A*d_h**g, 1e-9), size)
    ll = nbinom.logpmf(s_h[~c_h], n[~c_h], p[~c_h]).sum()
    if c_h.any():
        ll += nbinom.logsf(q_h[c_h] - 1, n[c_h], p[c_h]).sum()
    return -ll if np.isfinite(ll) else 1e12


def fit_learner(d_h, s_h, c_h, q_h, size, gamma0=-2.0):
    gamma0 = float(np.clip(gamma0, G_BOUNDS[0] + 1e-3, G_BOUNDS[1] - 1e-3))
    a0 = max(np.mean(s_h + 1)/np.mean(np.clip(d_h, .5, 1)**gamma0), 1e-3)
    res = minimize(nll_censored, x0=[np.log(a0), gamma0], args=(d_h, s_h, c_h, q_h, size),
                   method="L-BFGS-B", bounds=[(np.log(a0/50), np.log(a0*50)), G_BOUNDS])
    return float(np.exp(res.x[0])), float(res.x[1])


def _nb_q(mu, size, q):
    n, p = _nb(max(mu, 1e-9), size); return float(nbinom.ppf(q, n, p))


def world_params(W, t):
    if W["kind"] == "jump" and t >= 45:
        return W["A"]*1.25, W["g"]*0.8
    if W["kind"] == "trend":
        return W["A"]*(1.0 + 0.40*t/T_SIM), W["g"]
    return W["A"], W["g"]


def sim_policy(policy, seed, W):
    """policy ∈ {'v5', 'fixed'}; trả về lợi nhuận từng ngày (T_SIM)."""
    rng = default_rng(seed); size = W["size"]
    d_h, s_h, c_h, q_h = np.zeros(T_SIM), np.zeros(T_SIM), np.zeros(T_SIM, bool), np.zeros(T_SIM)
    A_l, g_l, delta, profit = W["A"]*1.5, W["g"]*0.6, 1.0, np.zeros(T_SIM)
    for t in range(T_SIM):
        A_t, g_t = world_params(W, t)
        at_block = t == PILOT or (t > PILOT and (t - PILOT) % BLOCK == 0)
        if at_block and t >= 8:                       # AW_CANDS = {toàn bộ}: học trên toàn lịch sử
            A_l, g_l = fit_learner(d_h[:t], s_h[:t], c_h[:t], q_h[:t], size, gamma0=g_l)
        if t < PILOT or at_block:
            if t < PILOT:
                nd = float(DISC_GRID[rng.integers(len(DISC_GRID))])
            elif policy == "fixed":
                nd = 1.0
            else:
                nd = lerner_delta(g_l); nd = delta if abs(nd - delta) < DEAD_ZONE else nd
            delta = nd
        cr = critical_ratio(delta)
        if policy == "fixed" or t < 10:
            q_t = _nb_q(A_l*delta**g_l, size, cr)
        else:
            sc = d_h[:t]**g_l; c = c_h[:t]
            q_t = km_quantile((s_h[:t]/sc)[~c], (q_h[:t]/sc)[c], cr)*delta**g_l
        if t >= 3:
            q_t = min(q_t, Q_CAP[0]*s_h[:t].max() + Q_CAP[1])
        q_t = max(q_t, 1.0)
        d_true = int(rng.negative_binomial(size, size/(size + A_t*delta**g_t)))
        sales = min(d_true, int(q_t)); profit[t] = delta*sales - K_COST*q_t
        d_h[t], s_h[t], c_h[t], q_h[t] = delta, sales, d_true >= q_t, q_t
    return profit


# =====================================================================
# CT10–13 — chứng nhận an toàn
# =====================================================================
def sigma2_lr(Z):
    z = Z - Z.mean(); n = len(z); g = lambda l: float(z[:n-l] @ z[l:]/n)
    rho = float(np.clip(g(1)/max(g(0), 1e-12), -0.97, 0.97)); a1 = 4*rho**2/((1-rho)**2*(1+rho)**2)
    B = int(min(max(np.floor(4*(n/100)**(2/9)), np.ceil(1.1447*(a1*n)**(1/3))), n//4))
    return g(0) + 2*sum((1 - l/(B+1))*g(l) for l in range(1, B+1)), B, g(0)


def delta_el(Z, eps):
    n, zmin, span = len(Z), Z.min(), np.ptp(Z)
    if span < 1e-12 or eps <= 0:
        return float(Z.mean())
    w_of = lambda e: (1/(Z+e))/(1/(Z+e)).sum()
    f = lambda e: -np.mean(np.log(n*w_of(e))) - eps
    lo = -zmin + 1e-12*span
    if f(lo) <= 0:
        return float(w_of(lo) @ Z)
    hi = -zmin + span
    while f(hi) > 0:
        hi = -zmin + 2*(hi + zmin)
    return float(w_of(brentq(f, lo, hi, xtol=1e-14*max(1, span))) @ Z)


def certify(Z, alpha=ALPHA):
    Z = np.asarray(Z, float); n = len(Z); s2, B, g0 = sigma2_lr(Z); tau = max(s2/max(g0, 1e-12), 1.0)
    eps = tau/(2*n)*chi2.ppf(1 - 2*alpha, 1); dEL = delta_el(Z, eps)
    if Z.mean() <= 0:
        p = 1.0
    elif Z.min() >= 0:
        p = 0.0
    else:
        hi = 1.0
        while delta_el(Z, hi) > 0 and hi < 1e6:
            hi *= 2
        p = 0.0 if delta_el(Z, hi) > 0 else float(0.5*chi2.sf(2*n*brentq(lambda e: delta_el(Z, e), 1e-12, hi)/tau, 1))
    return dict(n=n, mean_Z=float(Z.mean()), B=B, tau_n=float(tau), eps_DRO=float(eps), delta_EL=float(dEL), p=float(p))


def holm(p):
    p = np.asarray(p, float); o = np.argsort(p); adj = np.empty(len(p)); run = 0.0
    for i, k in enumerate(o):
        run = max(run, min(1.0, (len(p) - i)*p[k])); adj[k] = run
    return adj


def certify_category(A, g, size, seeds=TUNE_SEEDS):
    """Ba thế giới dựng từ ước lượng thật của danh mục (dừng / nhảy chế ngày 45 / trôi +40%),
    cùng NB size ước lượng. Dùng chính sách học V5 chỉ khi được chứng nhận hơn giá cố định ở CẢ BA (Holm)."""
    out = []
    for kind in ("stat", "jump", "trend"):
        W = dict(kind=kind, A=A, g=g, size=size)
        a = np.array([sim_policy("v5", sd, W) for sd in seeds]); b = np.array([sim_policy("fixed", sd, W) for sd in seeds])
        c = certify((a - b).ravel()); c["world"] = kind
        c["profit_v5"] = float(a.sum(1).mean()); c["profit_fixed"] = float(b.sum(1).mean()); out.append(c)
    for c, p in zip(out, holm([c["p"] for c in out])):
        c["p_holm"] = float(p); c["certified"] = bool(c["delta_EL"] > 0 and p <= ALPHA)
    return out, all(c["certified"] for c in out)
