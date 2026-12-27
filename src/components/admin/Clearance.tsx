// Trong ngăn kéo sản phẩm: hàng sắp hết hạn thì mỗi ngày bán giá nào (quy hoạch động theo tồn kho và hạn dùng)
import { useEffect, useState } from 'react'
import { Minus, Plus, Save, Tag } from 'lucide-react'
import type { Product } from '../../types'
import { api, type Clearance as Plan } from '../../api'
import { money } from '../../data/mockData'
import { num } from './shared'

const DOW = ['Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy', 'Chủ nhật']

function Stepper({ label, value, set, max }: { label: string; value: number; set: (n: number) => void; max: number }) {
  return (
    <div className="ad-stepper">
      <span>{label}</span>
      <div>
        <button type="button" onClick={() => set(Math.max(1, value - 1))} disabled={value <= 1} aria-label={`Bớt ${label}`}>
          <Minus size={16} />
        </button>
        <b>{value}</b>
        <button type="button" onClick={() => set(Math.min(max, value + 1))} disabled={value >= max} aria-label={`Thêm ${label}`}>
          <Plus size={16} />
        </button>
      </div>
    </div>
  )
}

export function Clearance({ p, onProduct, onPrice, toast }: { p: Product; onProduct: (p: Product) => void; onPrice: (p: Product, price: number) => Promise<void>; toast: (s: string) => void }) {
  const [stock, setStock] = useState(Math.min(60, Math.max(1, p.stock)))
  const [days, setDays] = useState(Math.min(14, Math.max(1, p.daysLeft ?? 1)))
  const [r, setR] = useState<Plan | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let live = true
    const t = setTimeout(
      () =>
        api
          .clearance(p.id, stock, days)
          .then((x) => {
            if (live) {
              setR(x)
              setErr('')
            }
          })
          .catch((e) => live && setErr(e.message)),
      200
    )
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [p.id, stock, days])
  const saveDays = async (d: number | null) => {
    setBusy(true)
    try {
      onProduct(await api.setLot(p.id, d))
      toast(d ? `Đã ghi: ${p.name} còn bán được ${d} ngày` : `Đã đánh dấu ${p.name} là hàng mới`)
    } catch (e) {
      toast((e as Error).message)
    }
    setBusy(false)
  }
  const more = r ? r.revenue - r.revenue_list : 0
  return (
    <section className="ad-clear">
      <h3>Hàng sắp hết hạn thì bán giá nào?</h3>
      <p className="ad-hint">Nhập số phần còn lại và số ngày còn bán được, tính cả hôm nay. Tiền nhập hàng đã trả rồi, nên mục tiêu là thu về nhiều nhất và bỏ đi ít nhất.</p>
      <div className="ad-steppers">
        <Stepper label="Còn (phần)" value={stock} set={setStock} max={60} />
        <Stepper label="Bán được (ngày)" value={days} set={setDays} max={14} />
        <button className="button button-outline" disabled={busy || p.daysLeft === days} onClick={() => saveDays(days)}>
          <Save size={15} /> {p.daysLeft === days ? 'Đã lưu hạn' : 'Lưu hạn dùng'}
        </button>
      </div>
      {err && <div className="ad-warn">{err}</div>}
      {r && (
        <>
          <div className="ad-plan">
            {r.path.map((x) => (
              <div key={x.day}>
                <span>{x.day === 0 ? 'Hôm nay' : x.day === 1 ? 'Ngày mai' : DOW[x.weekday]}</span>
                <b>{money(x.price)}</b>
                <small>
                  {x.delta > 0.995 ? 'giá gốc' : `giảm ${Math.round((1 - x.delta) * 100)}%`}, bán khoảng {num(x.sold)}
                </small>
              </div>
            ))}
          </div>
          <p className="ad-why">
            {r.delta > 0.995
              ? 'Chưa cần giảm: với số hàng và thời gian này, bán giá gốc là tốt nhất.'
              : `So với giữ giá gốc: ${more >= 0 ? 'thu thêm' : 'thu ít hơn'} khoảng ${money(Math.abs(more))}, hàng phải bỏ từ ${num(r.waste_list)} xuống ${num(r.waste)} phần.`}
            {r.days > 1 && ' Giá các ngày sau là dự kiến, sẽ tính lại theo số hàng còn thật.'}
            {!r.inside_A_d && ' Mức giảm này sâu hơn khoảng giá thường bán, nên kết quả kém chắc chắn hơn.'}
          </p>
          <div className="ad-clear-act">
            <button
              className="button button-primary"
              disabled={busy || Math.abs(r.price - p.current) < 100}
              onClick={async () => {
                setBusy(true)
                await onPrice(p, r.price)
                setBusy(false)
              }}
            >
              <Tag size={15} /> {Math.abs(r.price - p.current) < 100 ? 'Đang bán giá này' : `Bán ${money(r.price)} hôm nay`}
            </button>
            {p.daysLeft != null && (
              <button className="button button-outline" disabled={busy} onClick={() => saveDays(null)}>
                Đây là hàng mới
              </button>
            )}
          </div>
        </>
      )}
    </section>
  )
}
