# ShopMart × Model V5 — định giá động và đặt hàng hàng tươi (NCKH, FRN-50K)

Giao diện React (khách hàng + quản trị) nối với backend FastAPI chạy model V5 trên **dữ liệu bán thật FreshRetailNet-50K**.
Chạy được bằng một link web (Render), dùng tốt trên điện thoại.

## Gồm những gì

| Phần | Thư mục | Nội dung |
|---|---|---|
| Model V5 | `model/` | `v5_core.py` (CDL-H, γ, Lerner, PN-KM, chứng nhận NW/EL + Holm), `build_v5.py` (tải FRN-50K, dựng model, ghi `backend/app/data/v5_model.json`) |
| Backend | `backend/app/` | FastAPI: đăng ký/đăng nhập (bcrypt + JWT), sản phẩm từ dữ liệu thật, đơn hàng, đánh giá, áp giá V5, lịch sử điều chỉnh; Postgres qua `DATABASE_URL` (không đặt → SQLite) |
| Giao diện | `src/` | Gọi API qua `src/api.ts`; trang **Định giá động · Model V5** ở `src/components/admin/PricingV5.tsx` |
| Deploy | `Dockerfile`, `render.yaml`, `.github/workflows/build-v5-model.yml` | Một container phục vụ web + API; GitHub Action dựng model từ FRN-50K |

**Dữ liệu thật:** 400 chuỗi cửa hàng × sản phẩm lấy giống notebook V4 (seed 42). Mỗi sản phẩm trên web là một chuỗi thật, có lượng bán 90 ngày, giờ hết hàng và mức giá δ thực tế.
FRN-50K chỉ có tỉ lệ giá δ (giá bán/giá niêm yết), không có giá tiền, nên **giá niêm yết bằng đồng là giá minh họa** cố định theo mã sản phẩm. Mọi khuyến nghị V5 tính theo δ.

## Model V5 trên web

1. **CDL-H** khôi phục cầu bị che: D̂ = Y + ℓ(κ_d + Y)/(κ_d/m + 1 − ℓ), κ_d = 2, profile giờ ngày thường/cuối tuần.
2. **Độ co giãn γ** theo nhóm hàng + CI bootstrap cụm; kiểm tra chéo bằng **DML** (LightGBM, 5-fold).
3. **Giá** δ* = γk/(1+γ), k = 0,5, kẹp vào [0,70; 1] rồi vào **A_d** (phân vị 10–90% của log δ theo bối cảnh).
4. **Đặt hàng PN-KM:** u = s/δ^γ, Kaplan–Meier có kiểm duyệt, Q = δ*^γ·F̂⁻¹(cr), Q ≤ 2·max + 5.
5. **Chứng nhận an toàn:** mô phỏng 30 seed tune (42200–42229) trên 3 thế giới dựng từ ước lượng của nhóm (dừng / nhảy / trôi), Newey–West + empirical likelihood, Holm α = 0,05. Không được chứng nhận ở cả 3 → giữ giá niêm yết (δ = 1).

### V5.1 (đang chạy trên web)

Công thức CDL-H, Lerner, PN-KM giữ nguyên. Sửa bước chứng nhận trong `model/v51.py`:

- Độ dao động của cầu trong mô phỏng lấy từ dữ liệu (cv phần dư từng chuỗi) thay cho gần Poisson.
- Chứng nhận đúng chính sách được dùng: giá kẹp trong A_d.
- Seed chứng nhận 42300–42329, tách khỏi seed tune 42200–42229.
- δ = 0 trong dữ liệu gốc là thiếu giá: bỏ khỏi ước lượng γ.
- Báo cáo thêm độ nhạy: γ theo DML, giá vốn 40% và 60%.

Kết quả V5 cũ vẫn nằm trong trường `v5_goc` của `v5_model.json`.

Phần thêm ở backend: `dynamic.py` (giá theo tồn kho, hạn dùng, thứ trong tuần; quy hoạch động, γ thận trọng = đầu CI gần 0) và
`learning.py` (cập nhật γ từ đơn web; chỉ đề xuất, không tự đổi giá). Bảng mới: `product_lots`, `voucher_uses`, `model_runs`.

## Chạy trên máy

```bash
npm ci && npm run build                                   # build giao diện vào dist/
pip install -r backend/requirements.txt -r model/requirements-build.txt
python -m model.build_v5 --cache data_cache --boot 50     # tải FRN-50K (~vài trăm MB) và dựng model
ADMIN_EMAIL=ban@vidu.com ADMIN_PASSWORD=... uvicorn backend.app.main:app --port 8000
# mở http://localhost:8000  (hoặc `npm run dev` ở cổng 5173, /api tự chuyển sang 8000)
```

## Deploy lên Vercel (khuyên dùng — link web dùng được trên điện thoại)

1. Vào vercel.com → **Add New… → Project** → chọn repo này → **Import**. Ở bước cấu hình, chọn nhánh `feature/v5-backend` (hoặc sau khi tạo: Settings → Git → Production Branch = `feature/v5-backend`).
2. Tab **Storage** của project → **Create Database → Neon (Postgres)** → kết nối với project. Vercel tự thêm biến `DATABASE_URL`.
3. **Settings → Environment Variables**, thêm `ADMIN_EMAIL` = email của người quản trị.
4. **Deployments → Redeploy**. Link có dạng `https://<tên-project>.vercel.app`.
5. Mở link, bấm *Đăng nhập → Đăng ký* bằng đúng `ADMIN_EMAIL` → tài khoản đó là quản trị viên.

Khóa ký phiên đăng nhập tự sinh và lưu trong database (bảng `app_config`); muốn tự đặt thì thêm biến `JWT_SECRET`.

Vercel build giao diện bằng `npm run build`, còn `api/index.py` chạy backend FastAPI như một hàm Python (cấu hình trong `vercel.json`).

## Deploy lên Render (cách khác)

1. Vào tab **Actions** của repo → **Dựng model V5 (FRN-50K)** → *Run workflow* (nhánh `feature/v5-backend`). Chờ xong (dấu xanh), Action sẽ commit `backend/app/data/v5_model.json`.
2. Tạo Postgres miễn phí trên **Neon** (hoặc Supabase), copy chuỗi kết nối `postgresql://...`.
3. Trên **Render**: *New → Blueprint* → chọn repo, nhánh `feature/v5-backend`. Điền biến môi trường:
   - `DATABASE_URL` = chuỗi kết nối Neon
   - `ADMIN_EMAIL`, `ADMIN_PASSWORD` = tài khoản quản trị bạn muốn dùng
   - `JWT_SECRET` Render tự sinh
4. Deploy xong sẽ có link `https://shopmart-v5.onrender.com` (tên có thể khác). Gói miễn phí ngủ sau 15 phút không dùng; lần mở đầu chờ ~1 phút.

Đăng nhập bằng `ADMIN_EMAIL` để vào **Quản trị → Định giá động**; khách hàng tự đăng ký ở nút *Đăng nhập*.

## API chính

`POST /api/auth/register|login`, `GET /api/auth/me`, `GET /api/products`, `GET /api/products/{id}/history`, `GET /api/meta`,
`GET /api/v5/whatif?product=&delta=`, `POST /api/orders`, `GET /api/orders/mine`, quản trị: `GET /api/admin/orders`,
`POST /api/admin/products/{id}/apply-v5`, `POST /api/admin/apply-v5-all`, `GET /api/admin/price-history`. Tài liệu tự sinh: `/docs`.
