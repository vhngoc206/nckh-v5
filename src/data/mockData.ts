// Hằng số dùng chung cho giao diện. Sản phẩm, đơn hàng, đánh giá nay lấy từ backend (dữ liệu thật FRN-50K + cơ sở dữ liệu).

export const vouchers = [
  { code: 'NCKH2026', percent: 15, maxDiscount: 500000, description: 'Giảm 15% tối đa 500.000₫ mừng báo cáo NCKH' },
  { code: 'FREESHIP', percent: 0, maxDiscount: 35000, description: 'Miễn phí vận chuyển toàn quốc' },
  { code: 'WELCOME10', percent: 10, maxDiscount: 200000, description: 'Giảm 10% cho đơn hàng đầu tiên' },
]

export const money = (v: number) => `${Math.round(v).toLocaleString('vi-VN')}₫`

export const categoriesOf = (products: { category: string }[]) =>
  [...new Set(products.map((p) => p.category))].sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }))
