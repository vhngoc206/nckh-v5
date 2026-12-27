// Trợ giúp: cách dùng đúng với màn hình hiện có, và từ điển thuật ngữ
import { useState } from 'react'
import { ChevronDown, Search } from 'lucide-react'

const HOW: [string, string][] = [
  ['Đổi giá theo đề xuất', 'Mở Định giá động, bấm Áp dụng ở dòng sản phẩm. Giá trên cửa hàng đổi ngay, kho được cộng thêm phần còn thiếu.'],
  ['Thử một mức giá khác', 'Bấm vào tên sản phẩm, kéo thanh giá. Lượng khách, lượng nhập và lãi ước tính đổi theo. Ưng thì bấm Áp dụng ở cuối.'],
  ['Bán hết hàng sắp hết hạn', 'Bấm vào tên sản phẩm, kéo xuống mục hàng sắp hết hạn, nhập số phần và số ngày còn lại. Bạn sẽ có giá cho từng ngày.'],
  ['Lỡ áp dụng nhầm', 'Bấm Hoàn tác ở đầu trang Định giá động. Mỗi lần bấm trả lại một lần điều chỉnh, kể cả lần áp dụng cho tất cả.'],
  ['Xác nhận đơn hàng', 'Mở Đơn hàng, đổi trạng thái ở cột cuối. Hủy đơn thì hàng được cộng lại vào kho.'],
  ['Ẩn sản phẩm khỏi cửa hàng', 'Mở Sản phẩm, bấm biểu tượng thùng rác rồi xác nhận. Muốn bán lại thì bấm Chỉnh sửa và đổi trạng thái.'],
  ['Lấy số liệu cho báo cáo', 'Mở Báo cáo, bấm Xuất CSV. File mở được bằng Excel.'],
]
const TERMS: [string, string, string][] = [
  ['Giá gốc', 'giá niêm yết', 'Giá khi không giảm. Mọi đề xuất đều tính theo phần trăm của giá này.'],
  ['δ', 'delta, tỉ lệ giá', 'Giá bán chia giá gốc. δ = 0,92 nghĩa là bán bằng 92% giá gốc, tức giảm 8%.'],
  ['γ', 'gamma, độ co giãn', 'Khách nhạy với giá cỡ nào. γ = −3: giảm giá 10% thì lượng muốn mua tăng khoảng 37%. Càng âm, càng nhạy.'],
  ['CDL-H', 'khôi phục cầu', 'Cách ước tính khách thật sự muốn mua bao nhiêu trong những giờ kệ đã hết hàng.'],
  ['A_d', 'tập giá được phép', 'Khoảng giá cửa hàng thật thường bán. V5 không đề xuất ngoài khoảng này vì có quá ít dữ liệu để tin.'],
  ['Q', 'lượng đặt hàng', 'Số phần nên có trong kho cho một ngày, cân giữa thiếu hàng và ế hàng.'],
  ['PN-KM', 'cách tính Q', 'Lấy từ lịch sử bán của từng món, có xét những ngày hết hàng (ngày đó chỉ biết cầu ít nhất bằng số đã bán).'],
  ['DML', 'kiểm tra chéo', 'Một cách khác để đo γ bằng học máy. Hai cách ra gần nhau thì đáng tin hơn.'],
  ['Chứng nhận an toàn', 'CT10–13', 'Bài thử bằng mô phỏng: giá V5 phải lời hơn bán giá gốc trong cả 3 tình huống mới được dùng.'],
  ['Oracle', 'người biết trước', 'Người chơi giả định biết hết quy luật thị trường. Dùng làm mốc để đo model còn cách mức tốt nhất bao xa.'],
]

export function AdminHelp() {
  const [open, setOpen] = useState(0)
  const [q, setQ] = useState('')
  const t = TERMS.filter((x) => x.join(' ').toLowerCase().includes(q.trim().toLowerCase()))
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Trợ giúp</h1>
          <p>Cách làm những việc hay gặp, và giải thích các ký hiệu trong báo cáo.</p>
        </div>
      </div>
      <div className="ad-help">
        <section className="ad-card">
          <h2>Tôi muốn…</h2>
          {HOW.map(([title, text], i) => (
            <div className={`ad-faq ${open === i ? 'on' : ''}`} key={title}>
              <button aria-expanded={open === i} onClick={() => setOpen(open === i ? -1 : i)}>
                {title} <ChevronDown size={18} />
              </button>
              {open === i && <p>{text}</p>}
            </div>
          ))}
        </section>
        <section className="ad-card">
          <h2>Từ điển nhanh</h2>
          <label className="ad-find">
            <Search size={17} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm thuật ngữ" />
          </label>
          <dl className="ad-terms">
            {t.map(([a, b, c]) => (
              <div key={a}>
                <dt>
                  {a} <small>{b}</small>
                </dt>
                <dd>{c}</dd>
              </div>
            ))}
          </dl>
          {!t.length && <p className="ad-hint">Chưa có thuật ngữ này trong từ điển.</p>}
        </section>
      </div>
    </>
  )
}
