// Tab "Cách tính giá": đi qua 5 bước của V5 bằng số thật của một nhóm hàng
import { useState } from 'react'
import { ArrowRight, Check, ChevronDown, X } from 'lucide-react'
import type { ModelMeta } from '../../api'
import { catName, num, pctOf, signed, verdictOf, verdictText, VERDICT_LABEL } from './shared'

const WORLD = {
  stat: ['Thị trường ổn định', 'dừng'],
  jump: ['Khách đột ngột đổi thói quen', 'nhảy ngày 45'],
  trend: ['Nhu cầu tăng dần 40%', 'trôi +40%'],
} as const
const SENS = { dml: 'Khách ít nhạy với giá hơn (theo cách đo DML)', k40: 'Giá vốn 40% giá gốc', k60: 'Giá vốn 60% giá gốc' } as const
const f2 = (x: number) => num(x, 2)

export function HowItWorks({ meta }: { meta: ModelMeta }) {
  const [id, setId] = useState((meta.categories.find((c) => c.certified) ?? meta.categories[0]).category)
  const c = meta.categories.find((x) => x.category === id)!
  const sum = (a: number[]) => a.reduce((x, y) => x + y, 0)
  const lost = 1 - sum(meta.daily.sales) / Math.max(sum(meta.daily.demand), 1e-9)
  const more = (Math.pow(0.9, c.gamma) - 1) * 100
  const v = verdictOf(c)
  const pass = c.certificate.filter((w) => w.certified).length
  const clipped = Math.min(Math.max(c.delta_V4, c.A_d[0]), c.A_d[1])
  return (
    <>
      <div className="ad-pick" role="group" aria-label="Chọn nhóm hàng">
        {meta.categories.map((x) => (
          <button key={x.category} className={x.category === id ? 'on' : ''} onClick={() => setId(x.category)}>
            {catName(x.label)}
          </button>
        ))}
      </div>

      <ol className="ad-steps">
        <li>
          <h3>Tìm lại nhu cầu thật</h3>
          <p>Hết hàng thì không bán được, nhưng không có nghĩa là khách không muốn mua. V5 ước tính lại phần bị mất đó.</p>
          <div className="ad-fact">
            <b>{num(lost * 100)}%</b>
            <span>nhu cầu bị mất vì hết hàng, tính trên cả {meta.meta.n_series} chuỗi</span>
          </div>
        </li>
        <li>
          <h3>Đo khách nhạy với giá cỡ nào</h3>
          <p>So những ngày có giảm giá với ngày bán giá gốc, đã loại ảnh hưởng của ngày lễ và thứ trong tuần.</p>
          <div className="ad-fact">
            <b>+{num(more, 0)}%</b>
            <span>lượng khách muốn mua {catName(c.label).toLowerCase()} nếu giảm giá 10%</span>
          </div>
        </li>
        <li>
          <h3>Tính mức giá có lãi nhất</h3>
          <p>Giảm giá thì bán nhiều hơn nhưng lãi mỗi món ít đi. Công thức tìm điểm cân bằng, với giá vốn bằng một nửa giá gốc.</p>
          <div className="ad-fact">
            <b>{pctOf(c.delta_V4)}</b>
            <span>{c.delta_V4 < 0.995 ? 'giá gốc là mức công thức gợi ý' : 'giá gốc, tức là không nên giảm'}</span>
          </div>
        </li>
        <li>
          <h3>Không đi xa hơn mức thường bán</h3>
          <p>Có rất ít dữ liệu về những mức giá hiếm khi dùng, nên V5 chỉ chọn trong khoảng cửa hàng thường bán.</p>
          <div className="ad-fact">
            <b>{pctOf(clipped)}</b>
            <span>
              sau khi giới hạn trong khoảng {pctOf(c.A_d[0])}–{pctOf(c.A_d[1])} giá gốc
            </span>
          </div>
        </li>
        <li>
          <h3>Thử trước khi cho dùng</h3>
          <p>Chạy mô phỏng 90 ngày trong 3 tình huống. Phải thắng cách bán giá gốc ở cả 3 mới được dùng.</p>
          <ul className="ad-tests">
            {c.certificate.map((w) => (
              <li key={w.world} className={w.certified ? 'ok' : 'no'}>
                {w.certified ? <Check size={16} /> : <X size={16} />}
                <span>{WORLD[w.world][0]}</span>
                <b>{signed((w.profit_v5 / w.profit_fixed - 1) * 100)} lãi</b>
              </li>
            ))}
          </ul>
        </li>
      </ol>

      <div className={`ad-verdict ${v}`}>
        <div>
          <span>Kết luận cho {catName(c.label).toLowerCase()}</span>
          <h3>{VERDICT_LABEL[v]}</h3>
          <p>
            {verdictText(c)} Đạt {pass}/3 bài kiểm tra.
          </p>
        </div>
        <ArrowRight size={26} aria-hidden />
        <div className="ad-verdict-price">
          <b>{pctOf(c.delta_V5)}</b>
          <span>giá gốc</span>
        </div>
      </div>
      {c.sensitivity && (
        <section className="ad-card">
          <h2>Nếu giả định sai thì sao?</h2>
          <p className="ad-hint">Chạy lại bài kiểm tra ở bước 5 với giả định khác. Con số là tình huống xấu nhất trong 3 tình huống, so với bán giá gốc.</p>
          <div className="ad-sens">
            {c.sensitivity.map((x) => (
              <div key={x.case}>
                <span>{SENS[x.case]}</span>
                <b className={x.certified ? 'pos' : 'neg'}>{x.certified ? 'Vẫn đạt' : 'Không đạt'}</b>
                <small>{signed(x.worst * 100)} lãi</small>
              </div>
            ))}
          </div>
        </section>
      )}
      <p className="ad-hint">
        Sau khi có giá, V5 tính lượng nhập riêng cho từng sản phẩm từ lịch sử bán của chính món đó. Các món cùng nhóm có cùng tỉ lệ giảm khi hàng còn mới. Khi hàng sắp hết hạn, giá tính riêng theo số phần còn lại, số ngày và thứ trong tuần.
      </p>

      <details className="ad-more card">
        <summary>
          Bảng ước lượng và công thức đầy đủ (dùng cho báo cáo) <ChevronDown size={16} />
        </summary>
        <div className="ad-scroll">
          <table className="ad-table">
            <thead>
              <tr>
                <th>Nhóm</th>
                <th>γ chưa sửa hết hàng</th>
                <th>γ CDL-H [CI 95%]</th>
                <th>θ DML [CI 95%]</th>
                <th>A_d</th>
                <th>δ* V4</th>
                <th>δ* V5</th>
                <th>Chứng nhận (ΔEL; p Holm)</th>
              </tr>
            </thead>
            <tbody>
              {meta.categories.map((x) => (
                <tr key={x.category}>
                  <td>
                    <b>{x.label}</b>
                    <small>{x.n_series} chuỗi</small>
                  </td>
                  <td>{f2(x.gamma_naive)}</td>
                  <td>
                    <b>{f2(x.gamma)}</b> [{f2(x.gamma_CI[0])}; {f2(x.gamma_CI[1])}]
                  </td>
                  <td>
                    {f2(x.theta_DML)} [{f2(x.theta_DML_CI[0])}; {f2(x.theta_DML_CI[1])}]
                    <small>{x.dml_agrees ? 'hai khoảng tin cậy có giao nhau' : 'hai khoảng tin cậy không giao nhau'}</small>
                  </td>
                  <td>
                    [{f2(x.A_d[0])}; {f2(x.A_d[1])}]
                  </td>
                  <td>{f2(x.delta_V4)}</td>
                  <td>
                    <b>{f2(x.delta_V5)}</b>
                  </td>
                  <td>
                    {x.certificate.map((w) => (
                      <small key={w.world} className={w.certified ? 'pos' : 'neg'}>
                        {WORLD[w.world][1]}: {w.delta_EL > 0 ? '+' : ''}
                        {f2(w.delta_EL)}; {w.p_holm < 0.001 ? '<0,001' : f2(w.p_holm)}
                      </small>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ol className="ad-formulas">
          <li>
            <b>Khôi phục cầu (CDL-H):</b> D̂ = Y + ℓ(κ_d + Y)/(κ_d/m + 1 − ℓ), κ_d = 2, ℓ = tỉ lệ cầu rơi vào giờ hết hàng.
          </li>
          <li>
            <b>Độ co giãn:</b> log E[D] = α_s + γ·log δ + ngày lễ + thứ; CI bootstrap cụm theo chuỗi (B = {meta.meta.boot_B}); kiểm tra chéo bằng DML. θ DML chung ={' '}
            {f2(meta.meta.theta_DML_all[0])} ± {f2(meta.meta.theta_DML_all[1])}.
          </li>
          <li>
            <b>Giá:</b> δ* = γk/(1 + γ) nếu γ &lt; −1, ngược lại δ = 1; k = {f2(meta.meta.k_cost)}; kẹp vào [0,70; 1] rồi vào A_d (phân vị 10–90% của log δ theo bối cảnh).
          </li>
          <li>
            <b>Đặt hàng (PN-KM):</b> u = s/δ^γ, Kaplan–Meier có kiểm duyệt ở ngày hết hàng, Q = δ*^γ·F̂⁻¹(cr), cr = (δ* − k)/δ*, Q ≤ 2·max(bán) + 5.
          </li>
          <li>
            <b>Chứng nhận:</b> 30 seed riêng ({meta.meta.cert_seeds?.join('–') ?? 'seed tune'}), 3 thế giới, độ dao động cầu lấy từ dữ liệu, giá kẹp trong A_d; Newey–West + empirical likelihood, Holm α = {f2(meta.meta.alpha)}. Phải đạt cả 3.
          </li>
        </ol>
      </details>
    </>
  )
}
