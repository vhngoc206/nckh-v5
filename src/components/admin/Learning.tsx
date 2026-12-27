// Tab "Học từ đơn web": đơn thật trên web nói gì về độ nhạy giá, và các lần model được cập nhật
import { useEffect, useState } from 'react'
import { api, type Learned, type ModelRunRow } from '../../api'
import { catName, num, pctOf } from './shared'

/** Lượng mua tăng bao nhiêu % khi giảm giá 10%, đổi từ γ cho dễ hiểu */
const up = (g: number) => Math.round((Math.pow(0.9, g) - 1) * 100)

export function Learning() {
  const [rows, setRows] = useState<Learned[] | null>(null)
  const [runs, setRuns] = useState<ModelRunRow[]>([])
  const [err, setErr] = useState('')
  useEffect(() => {
    api.learning().then(setRows).catch((e) => setErr(e.message))
    api.modelRuns().then(setRuns).catch(() => undefined)
  }, [])
  if (err) return <div className="ad-warn">Chưa tải được: {err}</div>
  if (!rows) return <div className="ad-empty">Đang tính từ đơn hàng…</div>
  return (
    <>
      <section className="ad-card">
        <h2>Khách trên web nhạy với giá cỡ nào?</h2>
        <p className="ad-hint">
          Mỗi đơn mới giúp chỉnh lại ước lượng ban đầu từ dữ liệu thật. Một nhóm hàng cần ít nhất {rows[0]?.need} lượt mua ở từ 2 mức giá khác nhau. Khi đủ, hệ thống đưa ra đề xuất, còn giá chỉ đổi sau khi chạy lại bài kiểm tra an toàn.
        </p>
        <div className="ad-learn">
          {rows.map((r) => (
            <div key={r.category}>
              <b>{catName(r.label)}</b>
              <div className="ad-bar" role="img" aria-label={`${r.lines} trên ${r.need} lượt mua`}>
                <i style={{ width: `${Math.min(100, (r.lines / r.need) * 100)}%` }} />
              </div>
              <span>
                {r.lines}/{r.need} lượt mua, {r.levels} mức giá
              </span>
              <p>
                Giảm giá 10% thì lượng mua tăng khoảng <b>{up(r.post)}%</b>
                {Math.abs(r.post - r.prior) < 0.02 ? ', chưa khác ước lượng ban đầu.' : `, ban đầu ước lượng ${up(r.prior)}%.`}{' '}
                {r.ready
                  ? Math.abs(r.delta_new - r.delta_now) < 0.005
                    ? 'Đã đủ dữ liệu, giá khuyến nghị vẫn hợp lý.'
                    : `Đã đủ dữ liệu, nên thử đổi từ ${pctOf(r.delta_now)} sang ${pctOf(r.delta_new)} giá gốc sau khi kiểm tra lại.`
                  : 'Chưa đủ dữ liệu để kết luận.'}
              </p>
              <small>
                γ {num(r.post, 2)} [{num(r.post_CI[0], 2)}; {num(r.post_CI[1], 2)}], ban đầu {num(r.prior, 2)} [{num(r.prior_CI[0], 2)}; {num(r.prior_CI[1], 2)}]
              </small>
            </div>
          ))}
        </div>
      </section>
      <section className="ad-card">
        <h2>Các lần cập nhật model</h2>
        <div className="ad-scroll">
          <table className="ad-table">
            <thead>
              <tr>
                <th>Phiên bản</th>
                <th>Lên web lúc</th>
                <th>Giá khuyến nghị theo nhóm (so với giá gốc)</th>
              </tr>
            </thead>
            <tbody>
              {runs.map((r) => (
                <tr key={r.builtAt + r.version}>
                  <td>
                    <b>{r.version}</b>
                  </td>
                  <td>{r.at}</td>
                  <td>{r.summary.map((x) => `${catName(x.label)} ${pctOf(x.delta)}`).join(', ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  )
}
