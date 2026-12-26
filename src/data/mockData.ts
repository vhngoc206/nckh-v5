// Hằng số dùng chung cho giao diện. Sản phẩm, đơn hàng, đánh giá nay lấy từ backend (dữ liệu thật FRN-50K + cơ sở dữ liệu).

export const vouchers = [
  { code: 'TUOINGON', percent: 10, maxDiscount: 50000, description: 'Giảm 10% tối đa 50.000₫ cho đơn hàng tươi' },
  { code: 'FREESHIP', percent: 0, maxDiscount: 25000, description: 'Miễn phí giao hàng' },
  { code: 'CHAOBAN', percent: 15, maxDiscount: 40000, description: 'Giảm 15% tối đa 40.000₫ cho đơn đầu tiên' },
]

export const FREE_SHIP = 300000
export const SHIP_FEE = 25000

export const money = (v: number) => `${Math.round(v).toLocaleString('vi-VN')}₫`

const ORDER = ['Rau lá', 'Trái cây', 'Củ quả', 'Thịt tươi', 'Hải sản', 'Nấm & gia vị']
const rank = (c: string) => (ORDER.indexOf(c) < 0 ? 99 : ORDER.indexOf(c))
export const categoriesOf = (products: { category: string }[]) =>
  [...new Set(products.map((p) => p.category))].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b, 'vi', { numeric: true }))
