// Ngăn kéo chi tiết một sản phẩm: kéo thử giá, xem lãi ước tính, áp dụng
import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, TriangleAlert, X } from 'lucide-react'
import { Area, CartesianGrid, ComposedChart, Line, LineChart, ReferenceArea, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { Product } from '../../types'
import { api, type CategoryModel, type ProductHistory, type WhatIf } from '../../api'
import { money } from '../../data/mockData'
import { Clearance } from './Clearance'
import { Pic, num, pctOf, shortDate, verdictText } from './shared'

export function ProductPanel({
  p,
  cat,
  onClose,
  onApply,
  onCustom,
  onProduct,
  toast,
}: {
  onProduct: (p: Product) => void
  toast: (s: string) => void
  p: Product
  cat?: CategoryModel
  onClose: () => void
  onApply: (p: Product) => Promise<void>
  onCustom: (p: Product, price: number, stock: number) => Promise<void>
}) {
  const v = p.v5!
  const [curve, setCurve] = useState<WhatIf[] | null>(null)
  const [err, setErr] = useState('')
  const [h, setH] = useState<ProductHistory | null>(null)
  const [step, setStep] = useState(Math.round(v.delta * 100))
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    api.curve(p.id).then(setCurve).catch((e) => setErr(e.message))
    api.history(p.id).then(setH).catch(() => setH(null))
  }, [p.id])
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    addEventListener('keydown', esc)
    return () => removeEventListener('keydown', esc)
  }, [onClose])

  const isV5 = step === Math.round(v.delta * 100)
  const w = curve?.find((x) => Math.round(x.delta * 100) === step)
  const list = curve?.at(-1)
  const price = isV5 ? v.price : (w?.price ?? p.base * (step / 100))
  const Q = isV5 ? Math.round(v.Q) : Math.round(w?.Q ?? v.Q)
  const gain = w && list ? (w.expected_profit_rel - list.expected_profit_rel) * p.base : 0
  const now = Math.round((p.ratio ?? 1) * 100)
  const chart = useMemo(() => curve?.map((x) => ({ d: Math.round(x.delta * 100), profit: Math.round(x.expected_profit_rel * p.base) })) ?? [], [curve, p.base])
  const hist = useMemo(() => h?.dates.map((d, i) => ({ d: shortDate(d), sales: h.sales[i], demand: h.demand[i] })) ?? [], [h])
  const same = Math.abs(price - p.current) < 100 && p.stock >= Q

  const run = async () => {
    setBusy(true)
    await (isV5 ? onApply(p) : onCustom(p, price, Math.max(p.stock, Q)))
    setBusy(false)
  }

  return createPortal(
    <div className="ad-drawer-back" onClick={onClose}>
      <aside className="ad-drawer" role="dialog" aria-modal="true" aria-label={p.name} onClick={(e) => e.stopPropagation()}>
        <header className="ad-drawer-head">
          <Pic p={p} size={64} />
          <div>
            <h2>{p.name}</h2>
            <p>
              {p.category}, {p.unit?.toLowerCase()}. Giá gốc {money(p.base)}
            </p>
          </div>
          <button className="ad-x" onClick={onClose} aria-label="Đóng">
            <X size={20} />
          </button>
        </header>

        <div className="ad-drawer-body">
          {p.priceDataMissing && (
            <div className="ad-warn">
              <TriangleAlert size={18} />
              <span>Dữ liệu gốc của món này không ghi mức giá. Model tạm coi như bán giá gốc, nên phần dự báo khi giảm giá kém chắc chắn hơn.</span>
            </div>
          )}

          <section className="ad-try">
            <div className="ad-try-top">
              <div>
                <span>{isV5 ? 'Giá V5 đề xuất' : 'Giá bạn đang thử'}</span>
                <strong>{money(price)}</strong>
              </div>
              <em>{step === 100 ? 'Bằng giá gốc' : `Giảm ${100 - step}% so với giá gốc`}</em>
            </div>
            <div className="ad-slider">
              <i className="ad-slider-range" style={{ left: `${Math.max(0, ((v.A_d[0] - 0.7) / 0.3) * 100)}%`, right: `${((1 - v.A_d[1]) / 0.3) * 100}%` }} />
              <input type="range" min={70} max={100} value={step} onChange={(e) => setStep(+e.target.value)} aria-label="Kéo để thử mức giá khác" />
            </div>
            <div className="ad-slider-ends">
              <span>Giảm 30%</span>
              <span>Vùng xanh: mức giá thường bán</span>
              <span>Giá gốc</span>
            </div>
            <div className="ad-chips">
              <button className={isV5 ? 'on' : ''} onClick={() => setStep(Math.round(v.delta * 100))}>
                Giá V5
              </button>
              {now >= 70 && now <= 100 && (
                <button className={!isV5 && step === now ? 'on' : ''} onClick={() => setStep(now)}>
                  Đang bán
                </button>
              )}
              <button className={!isV5 && step === 100 ? 'on' : ''} onClick={() => setStep(100)}>
                Giá gốc
              </button>
            </div>
          </section>

          {err && <div className="ad-warn">Chưa tính được dự báo: {err}</div>}
          <section className="ad-result">
            <div>
              <span>Khách muốn mua</span>
              <b>{w ? num(w.expected_demand) : '…'}</b>
              <small>phần mỗi ngày</small>
            </div>
            <div>
              <span>Nên có trong kho</span>
              <b>{Q}</b>
              <small>phần, đang có {p.stock}</small>
            </div>
            <div className={gain < -1 ? 'bad' : gain > 1 ? 'good' : ''}>
              <span>Lãi ước tính</span>
              <b>{w ? money(w.expected_profit_rel * p.base) : '…'}</b>
              <small>
                {step === 100 ? 'mỗi ngày' : `${gain >= 0 ? 'hơn' : 'kém'} bán giá gốc ${money(Math.abs(gain))}`}
              </small>
            </div>
          </section>

          {w && !w.inside_A_d && (
            <div className="ad-warn">
              <TriangleAlert size={18} />
              <span>
                Mức này nằm ngoài khoảng cửa hàng thường bán ({pctOf(v.A_d[0])}–{pctOf(v.A_d[1])} giá gốc), nên dự báo kém chắc chắn.
              </span>
            </div>
          )}

          <section>
            <h3>Lãi mỗi ngày ở từng mức giá</h3>
            <div className="ad-chart" style={{ height: 170 }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chart} margin={{ top: 12, right: 12, left: 4, bottom: 0 }}>
                  <CartesianGrid stroke="#ebe9e0" vertical={false} />
                  <ReferenceArea x1={Math.max(70, Math.round(v.A_d[0] * 100))} x2={Math.round(v.A_d[1] * 100)} fill="#286747" fillOpacity={0.09} />
                  <XAxis dataKey="d" type="number" domain={[70, 100]} ticks={[70, 80, 90, 100]} tickFormatter={(x) => `${x}%`} tick={{ fontSize: 12 }} tickLine={false} axisLine={false} />
                  <YAxis tick={{ fontSize: 12 }} tickFormatter={(x) => `${num(x / 1000, 0)}k`} tickLine={false} axisLine={false} width={44} domain={['auto', 'auto']} />
                  <Tooltip formatter={(x) => [money(Number(x)), 'Lãi mỗi ngày']} labelFormatter={(x) => `${x}% giá gốc`} />
                  <Line dataKey="profit" stroke="#286747" strokeWidth={2} dot={false} isAnimationActive={false} />
                  {w && <ReferenceDot x={step} y={Math.round(w.expected_profit_rel * p.base)} r={6} fill="#c58b45" stroke="#fff" strokeWidth={2} />}
                </LineChart>
              </ResponsiveContainer>
            </div>
            {cat && (
              <p className="ad-why">
                <b>Vì sao V5 chọn {pctOf(v.delta)} giá gốc?</b> {verdictText(cat)}
                {!cat.certified && ' Đường lãi ở trên chỉ là ước tính trung bình của riêng món này, chưa tính rủi ro.'}
              </p>
            )}
          </section>

          <Clearance p={p} onProduct={onProduct} onPrice={(x, price) => onCustom(x, price, x.stock)} toast={toast} />

          <details className="ad-more">
            <summary>
              Lịch sử bán 97 ngày <ChevronDown size={16} />
            </summary>
            <div className="ad-legend">
              <span>
                <i style={{ background: '#286747' }} /> Bán được
              </span>
              <span>
                <i style={{ background: '#c58b45' }} /> Khách thật sự muốn mua (ước tính)
              </span>
            </div>
            <div className="ad-chart" style={{ height: 190 }}>
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={hist} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid stroke="#ebe9e0" vertical={false} />
                  <XAxis dataKey="d" tick={{ fontSize: 12 }} interval={23} tickLine={false} axisLine={false} />
                  <YAxis tick={{ fontSize: 12 }} tickLine={false} axisLine={false} />
                  <Tooltip formatter={(x) => num(Number(x))} />
                  <Area dataKey="demand" name="Khách muốn mua" stroke="#c58b45" strokeWidth={1.5} fill="#f3e3cc" isAnimationActive={false} />
                  <Area dataKey="sales" name="Bán được" stroke="#286747" strokeWidth={1.5} fill="#cfe3d6" isAnimationActive={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <p className="ad-hint">Khoảng cam là lượng mất đi do hết hàng: {p.stockoutDays} trên 97 ngày có lúc hết hàng.</p>
          </details>

          <details className="ad-more">
            <summary>
              Số liệu kỹ thuật <ChevronDown size={16} />
            </summary>
            <dl className="ad-tech">
              <dt>Chuỗi dữ liệu</dt>
              <dd>{p.frn?.label}</dd>
              <dt>Độ co giãn γ của nhóm</dt>
              <dd>
                {num(v.gamma, 2)} [{num(v.gamma_CI[0], 2)}; {num(v.gamma_CI[1], 2)}]
              </dd>
              <dt>δ* của V5</dt>
              <dd>{num(v.delta, 3)}</dd>
              <dt>Tập giá được phép A_d</dt>
              <dd>
                [{num(v.A_d[0], 2)}; {num(v.A_d[1], 2)}]
              </dd>
              <dt>Tỉ lệ tới hạn khi đặt hàng</dt>
              <dd>{w ? num(w.critical_ratio, 2) : num(v.critical_ratio, 2)}</dd>
            </dl>
            <p className="ad-hint">Cầu, lượng nhập và lãi cùng tính từ một phân phối cầu của sản phẩm (Kaplan–Meier, 97 ngày). Giá vốn giả định bằng 50% giá gốc; giá tiền là minh họa.</p>
          </details>
        </div>

        <footer className="ad-drawer-foot">
          <span>
            Đang bán <b>{money(p.current)}</b>
          </span>
          <button className="button button-primary" disabled={busy || same || !curve} onClick={run}>
            <Check size={17} />
            {same ? 'Đang dùng giá này' : `Áp dụng ${money(price)}`}
          </button>
        </footer>
      </aside>
    </div>,
    document.body
  )
}
