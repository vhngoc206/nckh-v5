// Trang "Định giá động" nối với Model V5 (backend /api/meta, /api/v5/whatif, /api/admin/...)
import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, Undo2, ShieldCheck, ShieldAlert, Sprout, X } from 'lucide-react'
import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend } from 'recharts'
import type { Product } from '../../types'
import { api, type ModelMeta, type PriceChangeRow, type ProductHistory, type UndoInfo, type WhatIf } from '../../api'
import { money } from '../../data/mockData'
import '../../v5.css'

const TABS = ['Khuyến nghị V5', 'Mô hình theo nhóm hàng', 'Doanh số thật', 'Lịch sử điều chỉnh'] as const
const pct = (x: number) => `${x > 0 ? '+' : ''}${x.toFixed(1)}%`
const f2 = (x: number) => x.toFixed(2).replace('.', ',')
const WORLD = { stat: 'Dừng', jump: 'Nhảy chế ngày 45', trend: 'Trôi +40%' } as const

export function PricingV5({
  products,
  onProducts,
  toast,
}: {
  products: Product[]
  onProducts: (fn: (all: Product[]) => Product[]) => void
  toast: (s: string) => void
}) {
  const [tab, setTab] = useState<(typeof TABS)[number]>('Khuyến nghị V5')
  const [meta, setMeta] = useState<ModelMeta | null>(null)
  const [err, setErr] = useState('')
  const [open, setOpen] = useState<Product | null>(null)
  const [busy, setBusy] = useState(false)
  const [last, setLast] = useState<UndoInfo | null>(null)
  const refreshUndo = () => api.undoInfo().then(setLast).catch(() => setLast(null))

  useEffect(() => {
    refreshUndo()
    api.meta().then(setMeta).catch((e) => setErr(e.message))
  }, [])

  const withV5 = products.filter((p) => p.v5)
  const avgChange = withV5.length
    ? withV5.reduce((s, p) => s + (p.v5!.price / p.current - 1) * 100, 0) / withV5.length
    : 0
  const certifiedCats = meta?.categories.filter((c) => c.certified).length ?? 0

  const replace = (p: Product) => onProducts((all) => all.map((x) => (x.id === p.id ? p : x)))
  const applyOne = async (p: Product) => {
    try {
      replace(await api.applyV5(p.id))
      refreshUndo()
      toast(`Đã áp dụng giá và lượng đặt V5 cho ${p.name}`)
    } catch (e) {
      toast((e as Error).message)
    }
  }
  const applyAll = async () => {
    if (!confirm('Áp dụng giá δ* và lượng đặt Q của V5 cho tất cả sản phẩm?')) return
    setBusy(true)
    try {
      const all = await api.applyV5All()
      onProducts(() => all)
      refreshUndo()
      toast(`Đã áp dụng V5 cho ${all.length} sản phẩm`)
    } catch (e) {
      toast((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const undoLast = async () => {
    if (!last?.batch || !confirm(`Trả giá và tồn kho của ${last.label} về trước lần điều chỉnh gần nhất?`)) return
    setBusy(true)
    try {
      const all = await api.undo(last.batch)
      onProducts(() => all)
      toast(`Đã hoàn tác: ${last.label}`)
    } catch (e) {
      toast((e as Error).message)
    } finally {
      refreshUndo()
      setBusy(false)
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Định giá động – Model V5</h1>
          <p>
            Giá và lượng đặt hàng tính từ dữ liệu bán thật FreshRetailNet-50K: khôi phục cầu bị che (CDL-H), độ co giãn γ,
            giá Lerner trong tập được phép A_d, đặt hàng PN-KM, có chứng nhận an toàn.
          </p>
        </div>
        <div className="heading-action">
          <span className={`live-status ${meta ? '' : 'offline-status'}`}>
            <i className="status-dot" /> {meta ? `Model ${meta.meta.version} | ${meta.meta.n_series} chuỗi thật` : 'Đang tải model'}
          </span>
        </div>
      </div>
      {err && <div className="v5-alert">{err}</div>}
      {meta?.meta.synthetic && <div className="v5-alert">Đang dùng dữ liệu thử nghiệm, chưa phải FRN-50K.</div>}

      <div className="pricing-tabs">
        {TABS.map((t) => (
          <button key={t} className={tab === t ? 'active' : ''} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>

      {tab === 'Khuyến nghị V5' && (
        <>
          <div className="pricing-overview">
            <div>
              <h2>{certifiedCats}/{meta?.categories.length ?? '–'} nhóm hàng được chứng nhận dùng giá học.</h2>
              <p>Nhóm chưa chứng nhận giữ giá niêm yết (δ = 1) — lớp an toàn CT10–13 của V5.</p>
              <span className="pricing-coverage">
                <Check size={14} /> {withV5.length} sản phẩm | {meta ? `${meta.meta.date_from} → ${meta.meta.date_to}` : ''}
              </span>
            </div>
            <div className="pricing-overview-stat">
              <span>THAY ĐỔI GIÁ TRUNG BÌNH</span>
              <b>{pct(avgChange)}</b>
              <small>so với giá hiện tại</small>
            </div>
            <Sprout className="pricing-sprout" size={58} />
          </div>
          <div className="table-panel">
            <div className="table-heading">
              <div>
                <h3>Khuyến nghị theo sản phẩm</h3>
                <p>Bấm vào một dòng để xem lịch sử bán thật và thử mức giá khác.</p>
              </div>
              <div className="v5-actions">
                {last?.batch && (
                  <button className="button button-outline" disabled={busy} onClick={undoLast}>
                    <Undo2 size={15} /> Hoàn tác ({last.label})
                  </button>
                )}
                <button className="button button-primary" disabled={busy} onClick={applyAll}>
                  Áp dụng V5 cho tất cả
                </button>
              </div>
            </div>
            <div className="table-scroll">
              <table className="v5-table">
                <thead>
                  <tr>
                    <th>SẢN PHẨM</th>
                    <th>GIÁ NIÊM YẾT</th>
                    <th>GIÁ HIỆN TẠI</th>
                    <th>GIÁ V5</th>
                    <th>THAY ĐỔI</th>
                    <th>ĐẶT HÀNG Q</th>
                    <th>CHẾ ĐỘ</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {withV5.map((p) => {
                    const v = p.v5!
                    const change = (v.price / p.current - 1) * 100
                    return (
                      <tr key={p.id} className="v5-row" onClick={() => setOpen(p)}>
                        <td>
                          <div className="table-product">
                            <img src={p.image} alt="" />
                            <span>
                              <b>{p.name}</b>
                              <small>
                                {p.frn?.label} | bán {p.sales90?.toFixed(0)} | hết hàng {p.stockoutDays} ngày
                              </small>
                            </span>
                          </div>
                        </td>
                        <td>{money(p.base)}</td>
                        <td>
                          {money(p.current)} <small className="v5-muted">δ={f2(p.ratio ?? 1)}</small>
                        </td>
                        <td>
                          <b className="suggested-price">{money(v.price)}</b> <small className="v5-muted">δ*={f2(v.delta)}</small>
                        </td>
                        <td>
                          <span className={`change-pill ${change < 0 ? 'v5-down' : ''}`}>{pct(change)}</span>
                        </td>
                        <td>
                          {Math.round(v.Q)} <small className="v5-muted">/ tồn {p.stock}</small>
                        </td>
                        <td>
                          <ModeBadge certified={v.certified} />
                        </td>
                        <td>
                          <button
                            className="apply-button"
                            onClick={(e) => {
                              e.stopPropagation()
                              applyOne(p)
                            }}
                          >
                            Áp dụng
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
          {meta && (
            <p className="v5-note">
              {meta.meta.price_note} Tên, ảnh và ngành hàng trên cửa hàng là nhãn minh họa gán cho các chuỗi ẩn danh của
              FRN-50K (mã gốc hiện dưới tên). Chi phí đơn vị k = {f2(meta.meta.k_cost)} × giá niêm yết.
            </p>
          )}
        </>
      )}

      {tab === 'Mô hình theo nhóm hàng' && meta && <CategoryTable meta={meta} />}
      {tab === 'Doanh số thật' && meta && <DailyChart meta={meta} />}
      {tab === 'Lịch sử điều chỉnh' && <PriceHistory />}

      {open && <ProductPanel p={open} onClose={() => setOpen(null)} />}
    </>
  )
}

function ModeBadge({ certified }: { certified: boolean }) {
  return certified ? (
    <span className="v5-badge v5-ok">
      <ShieldCheck size={13} /> Giá học
    </span>
  ) : (
    <span className="v5-badge v5-hold">
      <ShieldAlert size={13} /> Giữ giá cố định
    </span>
  )
}

function CategoryTable({ meta }: { meta: ModelMeta }) {
  return (
    <>
      <div className="table-panel">
        <div className="table-heading">
          <div>
            <h3>Ước lượng theo nhóm hàng</h3>
            <p>
              {meta.meta.n_series} chuỗi cửa hàng × sản phẩm, {meta.meta.n_rows.toLocaleString('vi-VN')} dòng; ngày có hết
              hàng {(meta.meta.stockout_day_share * 100).toFixed(1)}%. θ DML chung = {f2(meta.meta.theta_DML_all[0])} ±{' '}
              {f2(meta.meta.theta_DML_all[1])}.
            </p>
          </div>
        </div>
        <div className="table-scroll">
          <table className="v5-table">
            <thead>
              <tr>
                <th>NHÓM</th>
                <th>γ NAIVE</th>
                <th>γ CDL-H [CI 95%]</th>
                <th>θ DML [CI 95%]</th>
                <th>A_d</th>
                <th>δ* V4</th>
                <th>δ* V5</th>
                <th>CHỨNG NHẬN (ΔEL | p Holm)</th>
              </tr>
            </thead>
            <tbody>
              {meta.categories.map((c) => (
                <tr key={c.category}>
                  <td>
                    <b>{c.label}</b>
                    <small className="v5-muted v5-block">{c.n_series} chuỗi | {c.direction}</small>
                  </td>
                  <td>{f2(c.gamma_naive)}</td>
                  <td>
                    <b>{f2(c.gamma)}</b> [{f2(c.gamma_CI[0])}; {f2(c.gamma_CI[1])}]
                  </td>
                  <td>
                    {f2(c.theta_DML)} [{f2(c.theta_DML_CI[0])}; {f2(c.theta_DML_CI[1])}]
                    <small className={`v5-block ${c.dml_agrees ? 'v5-good' : 'v5-warn'}`}>
                      {c.dml_agrees ? 'khớp CDL-H' : 'lệch CDL-H'}
                    </small>
                  </td>
                  <td>
                    [{f2(c.A_d[0])}; {f2(c.A_d[1])}]
                  </td>
                  <td>{f2(c.delta_V4)}</td>
                  <td>
                    <b>{f2(c.delta_V5)}</b>
                  </td>
                  <td>
                    <ModeBadge certified={c.certified} />
                    <div className="v5-cert">
                      {c.certificate.map((w) => (
                        <span key={w.world} className={w.certified ? 'v5-good' : 'v5-warn'}>
                          {WORLD[w.world]}: {w.delta_EL > 0 ? '+' : ''}
                          {f2(w.delta_EL)} | {w.p_holm < 0.001 ? '<0,001' : f2(w.p_holm)}
                        </span>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="v5-formulas">
        <h3>Công thức V5 dùng trên trang này</h3>
        <ol>
          <li>
            <b>Khôi phục cầu (CDL-H):</b> D̂ = Y + ℓ·(κ_d + Y)/(κ_d/m + 1 − ℓ), κ_d = 2, ℓ = tỉ lệ cầu rơi vào giờ hết hàng
            (profile giờ theo ngày thường/cuối tuần).
          </li>
          <li>
            <b>Độ co giãn:</b> log E[D] = α_s + γ·log δ + ngày lễ + thứ; CI bootstrap cụm theo chuỗi (B = {meta.meta.boot_B});
            kiểm tra chéo bằng DML (LightGBM, 5-fold cross-fitting).
          </li>
          <li>
            <b>Giá:</b> δ* = γk/(1 + γ) (Lerner) với k = {f2(meta.meta.k_cost)}, kẹp vào [0,70; 1] rồi vào A_d = phân vị
            10–90% của log δ theo bối cảnh (CT7).
          </li>
          <li>
            <b>Đặt hàng (PN-KM):</b> u = s/δ^γ, Kaplan–Meier có kiểm duyệt ở ngày hết hàng, Q = δ*^γ·F̂⁻¹(cr), cr = (δ* − k)/δ*,
            Q ≤ 2·max(bán) + 5.
          </li>
          <li>
            <b>Chứng nhận (CT10–13):</b> mô phỏng 30 seed tune trên 3 thế giới dựng từ ước lượng của nhóm; Z = lợi nhuận/ngày
            (V5 − giá cố định), Newey–West + empirical likelihood, ε = τ_n/(2n)·χ²₁,₁₋₂α, Holm α = {f2(meta.meta.alpha)}. Chỉ dùng
            giá học khi được chứng nhận ở cả 3 thế giới.
          </li>
        </ol>
      </div>
    </>
  )
}

function DailyChart({ meta }: { meta: ModelMeta }) {
  const data = meta.dates.map((d, i) => ({
    d: d.slice(5),
    sales: meta.daily.sales[i],
    demand: meta.daily.demand[i],
    so: Math.round(meta.daily.stockout_share[i] * 1000) / 10,
  }))
  return (
    <div className="table-panel v5-chart-panel">
      <div className="table-heading">
        <div>
          <h3>Bán thật và cầu khôi phục — tổng {meta.meta.n_series} chuỗi</h3>
          <p>Khoảng giữa hai đường là cầu bị mất do hết hàng mà CDL-H ước tính.</p>
        </div>
      </div>
      <div className="v5-chart">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
            <CartesianGrid stroke="#e6e2d8" vertical={false} />
            <XAxis dataKey="d" tick={{ fontSize: 10 }} interval={13} />
            <YAxis yAxisId="q" tick={{ fontSize: 10 }} />
            <YAxis yAxisId="p" orientation="right" tick={{ fontSize: 10 }} unit="%" />
            <Tooltip />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            <Area yAxisId="q" dataKey="demand" name="Cầu khôi phục" stroke="#c58b45" fill="#f3e3cc" />
            <Area yAxisId="q" dataKey="sales" name="Bán thật" stroke="#2f6b4f" fill="#cfe3d6" />
            <Line yAxisId="p" dataKey="so" name="% chuỗi hết hàng" stroke="#a4552c" dot={false} strokeWidth={1.5} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

function PriceHistory() {
  const [rows, setRows] = useState<PriceChangeRow[] | null>(null)
  useEffect(() => {
    api.priceHistory().then(setRows).catch(() => setRows([]))
  }, [])
  return (
    <div className="table-panel">
      <div className="table-heading">
        <div>
          <h3>Lịch sử điều chỉnh</h3>
          <p>Mỗi lần áp dụng V5 hoặc sửa tay đều được lưu trong cơ sở dữ liệu.</p>
        </div>
      </div>
      <div className="table-scroll">
        <table className="v5-table">
          <thead>
            <tr>
              <th>THỜI GIAN</th>
              <th>SẢN PHẨM</th>
              <th>GIÁ CŨ → MỚI</th>
              <th>TỒN KHO</th>
              <th>NGUỒN</th>
            </tr>
          </thead>
          <tbody>
            {rows === null && (
              <tr>
                <td colSpan={5}>Đang tải…</td>
              </tr>
            )}
            {rows?.length === 0 && (
              <tr>
                <td colSpan={5}>Chưa có lần điều chỉnh nào.</td>
              </tr>
            )}
            {rows?.map((r) => (
              <tr key={r.id}>
                <td>{r.at}</td>
                <td>{r.name}</td>
                <td>
                  {money(r.oldPrice)} → <b>{money(r.newPrice)}</b>
                </td>
                <td>
                  {r.oldStock} → {r.newStock}
                </td>
                <td>{r.source}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function ProductPanel({ p, onClose }: { p: Product; onClose: () => void }) {
  const v = p.v5!
  const [h, setH] = useState<ProductHistory | null>(null)
  const [delta, setDelta] = useState(v.delta)
  const [w, setW] = useState<WhatIf | null>(null)
  useEffect(() => {
    api.history(p.id).then(setH).catch(() => setH(null))
  }, [p.id])
  useEffect(() => {
    const t = setTimeout(() => api.whatif(p.id, delta).then(setW).catch(() => setW(null)), 150)
    return () => clearTimeout(t)
  }, [p.id, delta])
  const data = useMemo(
    () =>
      h
        ? h.dates.map((d, i) => ({
            d: d.slice(5),
            sales: h.sales[i],
            demand: h.demand[i],
            disc: h.discount[i],
            so: h.stockout_hours[i] > 0 ? h.sales[i] : null,
          }))
        : [],
    [h]
  )
  return createPortal(
    <div className="modal-backdrop" onClick={onClose}>
      <div className="product-modal v5-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-heading">
          <div>
            <h2>{p.name}</h2>
            <p className="v5-muted">
              {p.frn?.label} | γ nhóm = {f2(v.gamma)} [{f2(v.gamma_CI[0])}; {f2(v.gamma_CI[1])}] | A_d = [{f2(v.A_d[0])}; {f2(v.A_d[1])}]
            </p>
          </div>
          <button className="icon-button" onClick={onClose} aria-label="Đóng">
            <X size={18} />
          </button>
        </div>
        <div className="v5-chart">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} margin={{ top: 8, right: 4, left: -18, bottom: 0 }}>
              <CartesianGrid stroke="#e6e2d8" vertical={false} />
              <XAxis dataKey="d" tick={{ fontSize: 10 }} interval={13} />
              <YAxis yAxisId="q" tick={{ fontSize: 10 }} />
              <YAxis yAxisId="r" orientation="right" domain={[0.5, 1]} tick={{ fontSize: 10 }} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Area yAxisId="q" dataKey="demand" name="Cầu khôi phục" stroke="#c58b45" fill="#f3e3cc" />
              <Area yAxisId="q" dataKey="sales" name="Bán thật" stroke="#2f6b4f" fill="#cfe3d6" />
              <Line yAxisId="q" dataKey="so" name="Ngày hết hàng" stroke="none" dot={{ r: 2.5, fill: '#a4552c' }} />
              <Line yAxisId="r" dataKey="disc" name="δ thực tế" stroke="#3d5a80" dot={false} strokeWidth={1.2} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <div className="v5-whatif">
          <label>
            Thử mức giá δ = <b>{f2(delta)}</b> ({w ? money(w.price) : '…'})
            <input type="range" min={0.7} max={1} step={0.01} value={delta} onChange={(e) => setDelta(Number(e.target.value))} />
          </label>
          {w && (
            <div className="v5-whatif-grid">
              <span>
                Cầu mỗi ngày <b>{f2(w.expected_demand)}</b>
              </span>
              <span>
                Đặt hàng Q <b>{Math.round(w.Q)}</b>
              </span>
              <span>
                Tỉ lệ tới hạn <b>{f2(w.critical_ratio)}</b>
              </span>
              <span>
                Lợi nhuận mỗi ngày <b>{money(w.expected_profit_rel * p.base)}</b>
              </span>
              {delta < 0.995 && (
                <span className={w.expected_profit_rel >= w.profit_at_list ? 'v5-good' : 'v5-warn'}>
                  So với giữ giá niêm yết{' '}
                  <b>
                    {w.expected_profit_rel >= w.profit_at_list ? '+' : ''}
                    {money((w.expected_profit_rel - w.profit_at_list) * p.base)}
                  </b>
                </span>
              )}
              <span className={w.inside_A_d ? 'v5-good' : 'v5-warn'}>{w.inside_A_d ? 'Trong A_d' : 'Ngoài tập giá được phép A_d'}</span>
            </div>
          )}
          <p className="v5-muted">
            V5 khuyến nghị δ* = {f2(v.delta)} ({money(v.price)}), Q = {Math.round(v.Q)}
            {v.certified ? '.' : '. Nhóm này chưa được chứng nhận nên V5 giữ giá niêm yết, dù ước lượng trung bình ở trên có thể cho thấy giảm giá lời hơn.'}
          </p>
          <p className="v5-muted">
            Cầu, lượng đặt và lợi nhuận cùng tính từ một phân phối cầu của sản phẩm (Kaplan–Meier, 97 ngày). Số tiền dựa trên giá
            niêm yết minh họa.
          </p>
        </div>
      </div>
    </div>,
    document.body
  )
}
