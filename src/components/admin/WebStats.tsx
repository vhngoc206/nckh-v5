// Báo cáo: doanh số trên web 14 ngày gần nhất và lượt dùng mã giảm giá (lấy từ cơ sở dữ liệu)
import { useEffect, useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api, type WebDaily } from '../../api'
import { money } from '../../data/mockData'
import { shortDate } from './shared'

export function WebStats() {
  const [d, setD] = useState<WebDaily | null>(null)
  useEffect(() => {
    api.webDaily().then(setD).catch(() => undefined)
  }, [])
  if (!d) return null
  const total = d.days.reduce((s, x) => s + x.orders, 0)
  return (
    <div className="reports-lower" style={{ marginTop: 15 }}>
      <section className="panel strategy-panel">
        <div className="panel-heading">
          <h3>Doanh thu web 14 ngày qua</h3>
        </div>
        {total ? (
          <div className="mini-line-chart" style={{ height: 160 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={d.days.map((x) => ({ ...x, d: shortDate(x.date) }))}>
                <CartesianGrid stroke="#ebe9e0" strokeDasharray="3 5" vertical={false} />
                <XAxis dataKey="d" tick={{ fontSize: 12 }} interval={3} />
                <YAxis tick={{ fontSize: 12 }} tickFormatter={(x) => `${Math.round(x / 1000)}k`} width={48} />
                <Tooltip formatter={(x) => money(Number(x))} />
                <Bar dataKey="revenue" name="Doanh thu" fill="#286747" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className="ad-hint">Chưa có đơn nào trong 14 ngày qua.</p>
        )}
      </section>
      <section className="panel price-report">
        <div className="panel-heading">
          <h3>Mã giảm giá đã dùng</h3>
        </div>
        {d.vouchers.length ? (
          d.vouchers.map((v) => (
            <div className="price-report-foot" key={v.code} style={{ marginTop: 10 }}>
              <span>
                {v.code}, {v.uses} lượt
              </span>
              <b>giảm {money(v.discount)}</b>
            </div>
          ))
        ) : (
          <p className="ad-hint">Chưa có lượt dùng mã nào kể từ khi bắt đầu ghi lại.</p>
        )}
      </section>
    </div>
  )
}
