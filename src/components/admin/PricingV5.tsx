// Trang "Định giá động": khuyến nghị theo nhóm hàng, cách tính giá, số liệu bán, lịch sử
import { useEffect, useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, CalendarClock, Check, Equal, PackagePlus, ShieldAlert, ShieldCheck, Tag, TriangleAlert, Undo2 } from 'lucide-react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { Product } from '../../types'
import { api, type CategoryModel, type ModelMeta, type PriceChangeRow, type UndoInfo } from '../../api'
import { money } from '../../data/mockData'
import { HowItWorks } from './HowItWorks'
import { Learning } from './Learning'
import { ProductPanel } from './ProductPanel'
import { Pic, PriceRuler, VERDICT_LABEL, actionOf, catName, changeOf, needStock, num, shortDate, signed, targetStock, verdictOf, verdictText, type Action } from './shared'

const TABS = ['Khuyến nghị', 'Cách tính giá', 'Số liệu bán', 'Học từ đơn web', 'Lịch sử'] as const
type Filter = 'all' | Action | 'stock' | 'expiry'
type Ask = { title: string; text: React.ReactNode; ok: string; run: () => Promise<void> }

export function PricingV5({
  products,
  onProducts,
  toast,
  query,
}: {
  products: Product[]
  onProducts: (fn: (all: Product[]) => Product[]) => void
  toast: (s: string) => void
  query: string
}) {
  const [tab, setTab] = useState<(typeof TABS)[number]>('Khuyến nghị')
  const [meta, setMeta] = useState<ModelMeta | null>(null)
  const [err, setErr] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [filter, setFilter] = useState<Filter>('all')
  const [ask, setAsk] = useState<Ask | null>(null)
  const [last, setLast] = useState<UndoInfo | null>(null)
  const refreshUndo = () => api.undoInfo().then(setLast).catch(() => setLast(null))
  useEffect(() => {
    refreshUndo()
    api.meta().then(setMeta).catch((e) => setErr(e.message))
  }, [])

  const all = useMemo(() => products.filter((p) => p.v5), [products])
  const count = (f: Filter) => all.filter((p) => match(p, f)).length
  const q = query.trim().toLowerCase()
  const shown = all.filter((p) => match(p, filter) && (!q || `${p.name} ${p.category} ${p.id}`.toLowerCase().includes(q)))
  const todo = all.filter((p) => actionOf(p) !== 'keep' || needStock(p) > 0)
  const open = openId ? all.find((p) => p.id === openId) : undefined

  const guard = async (fn: () => Promise<string>) => {
    setBusy(true)
    try {
      toast(await fn())
    } catch (e) {
      toast((e as Error).message)
    } finally {
      refreshUndo()
      setBusy(false)
    }
  }
  const replace = (p: Product) => onProducts((a) => a.map((x) => (x.id === p.id ? p : x)))
  const applyOne = (p: Product) =>
    guard(async () => {
      const n = await api.applyV5(p.id)
      replace(n)
      return `${p.name}: đang bán ${money(n.current)}, kho ${n.stock} phần`
    })
  const applyCustom = (p: Product, price: number, stock: number) =>
    guard(async () => {
      const n = await api.patchProduct(p.id, { current: price, stock })
      replace(n)
      return `${p.name}: đang bán ${money(n.current)} (giá bạn tự chọn)`
    })
  const askAll = () => {
    const c = (a: Action) => all.filter((p) => actionOf(p) === a).length
    setAsk({
      title: 'Áp dụng khuyến nghị cho cả cửa hàng?',
      text: (
        <ul>
          <li>{c('down')} sản phẩm giảm giá</li>
          <li>{c('up')} sản phẩm tăng về gần giá gốc</li>
          <li>{c('keep')} sản phẩm giữ nguyên giá</li>
          <li>{all.filter((p) => needStock(p) > 0).length} sản phẩm được cộng thêm hàng vào kho</li>
        </ul>
      ),
      ok: 'Áp dụng tất cả',
      run: () =>
        guard(async () => {
          const a = await api.applyV5All()
          onProducts(() => a)
          return `Đã áp dụng khuyến nghị cho ${a.length} sản phẩm`
        }),
    })
  }
  const askUndo = () =>
    last?.batch &&
    setAsk({
      title: `Hoàn tác thay đổi của ${last.label}?`,
      text: <p>Giá quay về mức trước lần điều chỉnh gần nhất. Hàng khách đã mua trong lúc đó vẫn được trừ khỏi kho.</p>,
      ok: 'Hoàn tác',
      run: () =>
        guard(async () => {
          const a = await api.undo(last.batch!)
          onProducts(() => a)
          return `Đã hoàn tác: ${last.label}`
        }),
    })

  const FILTERS: { id: Filter; label: string; icon: typeof Tag }[] = [
    { id: 'all', label: 'Tất cả', icon: Tag },
    { id: 'down', label: 'Nên giảm giá', icon: ArrowDown },
    { id: 'up', label: 'Nên tăng về gần giá gốc', icon: ArrowUp },
    { id: 'keep', label: 'Giữ nguyên giá', icon: Equal },
    { id: 'stock', label: 'Cần nhập thêm', icon: PackagePlus },
    { id: 'expiry', label: 'Sắp hết hạn', icon: CalendarClock },
  ]

  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Định giá động</h1>
          <p>Model V5 đề xuất giá bán và lượng hàng nên có cho từng sản phẩm. Giá trên cửa hàng chỉ đổi khi bạn bấm áp dụng.</p>
        </div>
        <div className="heading-action ad-acts">
          {last?.batch && (
            <button className="button button-outline" disabled={busy} onClick={askUndo}>
              <Undo2 size={17} /> Hoàn tác
            </button>
          )}
          <button className="button button-primary" disabled={busy || !todo.length} onClick={askAll}>
            <Check size={17} /> {todo.length || !all.length ? 'Áp dụng tất cả' : 'Đã áp dụng hết'}
          </button>
        </div>
      </div>
      {err && <div className="ad-warn">Chưa tải được kết quả model: {err}</div>}
      {meta?.meta.synthetic && <div className="ad-warn">Đang dùng dữ liệu thử nghiệm, chưa phải FRN-50K.</div>}

      <div className="pricing-tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'active' : ''} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>

      {tab === 'Khuyến nghị' && (
        <>
          <div className="ad-filters">
            {FILTERS.map(({ id, label, icon: Icon }) => (
              <button key={id} className={`${id} ${filter === id ? 'on' : ''}`} aria-pressed={filter === id} onClick={() => setFilter(id)}>
                <Icon size={18} />
                <b>{count(id)}</b>
                <span>{label}</span>
              </button>
            ))}
          </div>
          <div className="ad-key">
            <span>
              <i className="k-range" /> Khoảng giá thường bán
            </span>
            <span>
              <i className="k-now" /> Đang bán
            </span>
            <span>
              <i className="k-target" /> V5 đề xuất
            </span>
            <span>Thước chạy từ 65% đến 100% giá gốc</span>
          </div>

          {meta?.categories.map((c) => {
            const rows = shown.filter((p) => p.frn?.category === c.category)
            return rows.length ? <Group key={c.category} c={c} rows={rows} busy={busy} onOpen={setOpenId} onApply={applyOne} /> : null
          })}
          {meta && !shown.length && (
            <div className="ad-empty">
              <h3>Không có sản phẩm nào ở mục này</h3>
              <p>{q ? `Không tìm thấy “${query}”. Thử từ khóa khác.` : 'Chọn “Tất cả” để xem lại toàn bộ sản phẩm.'}</p>
              {!q && (
                <button className="button button-outline" onClick={() => setFilter('all')}>
                  Xem tất cả
                </button>
              )}
            </div>
          )}
          {!meta && !err && <div className="ad-empty">Đang tải khuyến nghị…</div>}
          <p className="ad-hint">Lịch sử bán là dữ liệu thật FreshRetailNet-50K. Tên, ảnh và giá tiền là minh họa, vì bộ dữ liệu chỉ có tỉ lệ giá bán so với giá gốc.</p>
        </>
      )}
      {tab === 'Cách tính giá' && meta && <HowItWorks meta={meta} />}
      {tab === 'Số liệu bán' && meta && <Daily meta={meta} />}
      {tab === 'Học từ đơn web' && <Learning />}
      {tab === 'Lịch sử' && <History />}

      {open && <ProductPanel key={open.id} p={open} cat={meta?.categories.find((c) => c.category === open.frn?.category)} onClose={() => setOpenId(null)} onApply={applyOne} onCustom={applyCustom} onProduct={replace} toast={toast} />}
      {ask && (
        <div className="ad-ask-back" onClick={() => setAsk(null)}>
          <div className="ad-ask" role="alertdialog" aria-modal="true" aria-label={ask.title} onClick={(e) => e.stopPropagation()}>
            <h3>{ask.title}</h3>
            {ask.text}
            <div>
              <button className="button button-outline" onClick={() => setAsk(null)}>
                Để sau
              </button>
              <button
                className="button button-primary"
                autoFocus
                onClick={() => {
                  setAsk(null)
                  ask.run()
                }}
              >
                {ask.ok}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

const match = (p: Product, f: Filter) => (f === 'all' ? true : f === 'stock' ? needStock(p) > 0 : f === 'expiry' ? p.daysLeft != null && p.daysLeft <= 2 : actionOf(p) === f)

function Group({ c, rows, busy, onOpen, onApply }: { c: CategoryModel; rows: Product[]; busy: boolean; onOpen: (id: string) => void; onApply: (p: Product) => void }) {
  const v = verdictOf(c)
  return (
    <section className="ad-group">
      <header>
        <h2>{catName(c.label)}</h2>
        <span className={`ad-tag ${v}`}>
          {v === 'caution' ? <ShieldAlert size={15} /> : v === 'ok' ? <ShieldCheck size={15} /> : <Equal size={15} />}
          {VERDICT_LABEL[v]}
        </span>
        <p>{verdictText(c)}</p>
      </header>
      {rows.map((p) => {
        const a = actionOf(p),
          need = needStock(p)
        const done = a === 'keep' && need === 0
        return (
          <div className="ad-row" key={p.id}>
            <button className="ad-row-name" onClick={() => onOpen(p.id)}>
              <Pic p={p} />
              <span>
                <b>{p.name}</b>
                {p.priceDataMissing ? (
                  <small className="warn">
                    <TriangleAlert size={13} /> Dữ liệu giá bị thiếu
                  </small>
                ) : p.daysLeft != null ? (
                  <small className={p.daysLeft <= 2 ? 'warn' : ''}>{p.daysLeft ? `Còn bán được ${p.daysLeft} ngày` : 'Đã quá hạn, nên bỏ khỏi kệ'}</small>
                ) : (
                  <small>{p.unit}</small>
                )}
              </span>
            </button>
            <PriceRuler now={p.ratio ?? 1} target={p.v5!.delta} range={p.v5!.A_d} />
            <div className="ad-row-price">
              <b>{money(p.v5!.price)}</b>
              {a === 'keep' ? <small>giữ nguyên</small> : <small>đang bán {money(p.current)}</small>}
            </div>
            <span className={`ad-move ${a}`}>
              {a === 'down' ? <ArrowDown size={14} /> : a === 'up' ? <ArrowUp size={14} /> : null}
              {a === 'keep' ? 'Không đổi' : signed(changeOf(p))}
            </span>
            <div className="ad-row-stock">
              <b>{need ? `Nhập thêm ${need}` : 'Đủ hàng'}</b>
              <small>
                kho {p.stock}, nên có {targetStock(p)}
              </small>
            </div>
            {done ? (
              <span className="ad-done">
                <Check size={16} /> Đã khớp
              </span>
            ) : (
              <button className="apply-button" disabled={busy} onClick={() => onApply(p)} aria-label={`Áp dụng cho ${p.name}`}>
                Áp dụng
              </button>
            )}
          </div>
        )
      })}
    </section>
  )
}

function Daily({ meta }: { meta: ModelMeta }) {
  const data = meta.dates.map((d, i) => ({ d: shortDate(d), sales: meta.daily.sales[i], demand: meta.daily.demand[i], so: Math.round(meta.daily.stockout_share[i] * 100) }))
  const axis = { tick: { fontSize: 12 }, tickLine: false, axisLine: false } as const
  return (
    <>
      <section className="ad-card">
        <h2>Bán được bao nhiêu, khách muốn mua bao nhiêu</h2>
        <p className="ad-hint">
          Tổng {meta.meta.n_series} chuỗi cửa hàng và sản phẩm, {shortDate(meta.meta.date_from)}–{shortDate(meta.meta.date_to)}/2024. Phần cam là nhu cầu bị mất do hết hàng.
        </p>
        <div className="ad-legend">
          <span>
            <i style={{ background: '#286747' }} /> Bán được
          </span>
          <span>
            <i style={{ background: '#c58b45' }} /> Khách thật sự muốn mua (ước tính)
          </span>
        </div>
        <div className="ad-chart" style={{ height: 290 }}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 8, right: 8, left: -10, bottom: 0 }}>
              <CartesianGrid stroke="#ebe9e0" vertical={false} />
              <XAxis dataKey="d" interval={13} {...axis} />
              <YAxis {...axis} />
              <Tooltip formatter={(x) => num(Number(x), 0)} />
              <Area dataKey="demand" name="Khách muốn mua" stroke="#c58b45" strokeWidth={2} fill="#f3e3cc" />
              <Area dataKey="sales" name="Bán được" stroke="#286747" strokeWidth={2} fill="#cfe3d6" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>
      <section className="ad-card">
        <h2>Mỗi ngày có bao nhiêu chuỗi bị hết hàng</h2>
        <p className="ad-hint">Trung bình {num(meta.meta.stockout_day_share * 100)}% số ngày có lúc hết hàng.</p>
        <div className="ad-chart" style={{ height: 180 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 8, left: -10, bottom: 0 }}>
              <CartesianGrid stroke="#ebe9e0" vertical={false} />
              <XAxis dataKey="d" interval={13} {...axis} />
              <YAxis unit="%" {...axis} />
              <Tooltip formatter={(x) => `${x}%`} cursor={{ fill: '#f7f6f1' }} />
              <Bar dataKey="so" name="Chuỗi hết hàng" fill="#a9bfa6" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </>
  )
}

const SOURCE: Record<string, string> = { V5: 'Theo V5', 'thủ công': 'Tự chọn giá', 'Hoàn tác': 'Hoàn tác' }
function History() {
  const [rows, setRows] = useState<PriceChangeRow[] | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    api.priceHistory().then(setRows).catch((e) => setErr(e.message))
  }, [])
  if (err) return <div className="ad-warn">Chưa tải được lịch sử: {err}</div>
  if (!rows) return <div className="ad-empty">Đang tải lịch sử…</div>
  if (!rows.length)
    return (
      <div className="ad-empty">
        <h3>Chưa có lần điều chỉnh nào</h3>
        <p>Khi bạn áp dụng khuyến nghị hoặc tự đổi giá, thay đổi sẽ hiện ở đây.</p>
      </div>
    )
  return (
    <section className="ad-card ad-scroll">
      <table className="ad-table">
        <thead>
          <tr>
            <th>Thời gian</th>
            <th>Sản phẩm</th>
            <th>Giá cũ</th>
            <th>Giá mới</th>
            <th>Tồn kho</th>
            <th>Cách đổi</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>{r.at}</td>
              <td>
                <b>{r.name}</b>
              </td>
              <td>{money(r.oldPrice)}</td>
              <td>
                <b>{money(r.newPrice)}</b>
              </td>
              <td>
                {r.oldStock} → {r.newStock}
              </td>
              <td>{SOURCE[r.source] ?? r.source}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
