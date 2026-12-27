// Phần dùng chung của trang quản trị: ảnh có dự phòng, thước giá, cách phân loại và diễn giải khuyến nghị V5
import { useState } from 'react'
import type { Product } from '../../types'
import type { CategoryModel } from '../../api'

export const pctOf = (x: number) => `${Math.round(x * 100)}%`
export const num = (x: number, d = 1) => x.toFixed(d).replace('.', ',')
export const signed = (x: number, d = 1) => (Math.abs(x) < 0.5 / 10 ** d ? `${num(0, d)}%` : `${x > 0 ? '+' : ''}${num(x, d)}%`)
export const shortDate = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`

export type Action = 'down' | 'up' | 'keep'
/** So giá đang bán với giá V5 (lệch dưới 0,5% coi như không đổi). */
export const changeOf = (p: Product) => (p.v5 ? (p.v5.price / p.current - 1) * 100 : 0)
export const actionOf = (p: Product): Action => {
  const c = changeOf(p)
  return c < -0.5 ? 'down' : c > 0.5 ? 'up' : 'keep'
}
export const targetStock = (p: Product) => Math.round(p.v5?.Q ?? 0)
export const needStock = (p: Product) => Math.max(0, targetStock(p) - p.stock)
/** Sắp hết = còn dưới một nửa lượng V5 khuyên có cho một ngày. */
export const isLow = (p: Product) => p.stock <= 0 || p.stock < targetStock(p) / 2

export type Verdict = 'ok' | 'caution' | 'list'
/** Ba lý do khác nhau dẫn tới giá V5; hai loại sau đều bán giá gốc nhưng vì lý do khác hẳn nhau. */
export const verdictOf = (c: CategoryModel): Verdict => (c.certified ? 'ok' : c.delta_V4 < 0.995 ? 'caution' : 'list')
export const VERDICT_LABEL: Record<Verdict, string> = {
  ok: 'Được giảm giá',
  caution: 'Chưa đủ an toàn để giảm',
  list: 'Bán giá gốc là tốt nhất',
}
export const verdictText = (c: CategoryModel) => {
  const v = verdictOf(c)
  if (v === 'ok')
    return `Khách rất nhạy với giá. Cách định giá của V5 lời hơn bán giá gốc trong cả 3 tình huống mô phỏng, nên được giảm còn ${pctOf(c.delta_V5)} giá gốc.`
  if (v === 'caution')
    return `Công thức gợi ý giảm còn ${pctOf(c.delta_V4)}, nhưng chưa qua đủ 3 bài kiểm tra an toàn nên vẫn giữ giá gốc.`
  return 'Giảm giá có thêm người mua, nhưng không đủ bù phần lãi mất đi trên mỗi món.'
}
/** 'Nhóm 29 – Hải sản' → 'Hải sản' */
export const catName = (label: string) => label.split(' – ')[1] ?? label

export function Pic({ p, size = 48 }: { p: Pick<Product, 'image' | 'icon' | 'name'>; size?: number }) {
  const [bad, setBad] = useState(false)
  return (
    <span className="ad-pic" style={{ width: size, height: size, fontSize: size * 0.5 }}>
      {bad || !p.image ? <span aria-hidden>{p.icon ?? '🛒'}</span> : <img src={p.image} alt="" loading="lazy" onError={() => setBad(true)} />}
    </span>
  )
}

const LO = 0.65
const pos = (d: number) => `${Math.min(100, Math.max(0, ((d - LO) / (1 - LO)) * 100))}%`

/** Thước giá: từ 65% đến 100% giá gốc. Vùng xanh nhạt = mức giá cửa hàng thường bán, vòng rỗng = giá đang bán, chấm đặc = giá V5. */
export function PriceRuler({ now, target, range }: { now: number; target: number; range: [number, number] }) {
  const same = Math.abs(now - target) < 0.005
  const a = Math.max(LO, Math.min(now, target)),
    b = Math.max(now, target)
  return (
    <div
      className="ruler"
      role="img"
      aria-label={`Đang bán ${pctOf(now)} giá gốc, V5 đề xuất ${pctOf(target)}`}
      title={`Đang bán ${pctOf(now)}, V5 đề xuất ${pctOf(target)}, thường bán ${pctOf(range[0])}–${pctOf(range[1])} giá gốc`}
    >
      <i className="ruler-range" style={{ left: pos(range[0]), right: `calc(100% - ${pos(range[1])})` }} />
      {!same && <i className={`ruler-move ${target < now ? 'down' : 'up'}`} style={{ left: pos(a), right: `calc(100% - ${pos(b)})` }} />}
      {!same && <i className="ruler-now" style={{ left: pos(now) }} />}
      <i className="ruler-target" style={{ left: pos(target) }} />
    </div>
  )
}
