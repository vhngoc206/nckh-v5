export type Page = 'overview' | 'pricing' | 'products' | 'reports' | 'orders' | 'settings' | 'help'
export type ClientPage = 'home' | 'catalog' | 'bestsellers' | 'recommended' | 'about' | 'contact'

// Danh mục lấy từ dữ liệu thật FRN-50K (mã nhóm hàng đã ẩn danh), ví dụ 'Nhóm hàng 29'
export type Category = string

export interface V5Info {
  delta: number            // δ* = giá bán / giá niêm yết do V5 khuyến nghị
  mode: 'hoc' | 'gia_co_dinh'
  Q: number                // lượng đặt hàng PN-KM
  critical_ratio: number
  expected_demand: number
  expected_profit_rel: number
  A_d: [number, number]    // tập giá được phép (CT7)
  gamma: number
  gamma_CI: [number, number]
  certified: boolean
  price: number            // giá tiền tương ứng δ*
}

export interface Product {
  id: string
  name: string
  category: Category
  image: string
  base: number
  current: number
  stock: number
  status: 'Đang bán' | 'Tạm ẩn'
  description?: string
  specs?: { label: string; value: string }[]
  rating?: number
  reviewCount?: number
  badge?: string | null
  unit?: string            // quy cách, ví dụ 'Túi 500g'
  icon?: string
  sold?: number            // lượng đã bán (dữ liệu thật FRN-50K)
  frn?: { category: number; label: string }
  ratio?: number           // δ đang áp dụng
  sales90?: number
  stockoutDays?: number
  shelfDays?: number       // hạn dùng khi mới nhập
  daysLeft?: number | null // số ngày còn bán được (admin nhập), null = hàng mới
  priceDataMissing?: boolean   // dữ liệu gốc ghi δ = 0 ở mọi ngày
  v5?: V5Info
}

export interface SettingsData {
  storeName: string
  email: string
  phone: string
  dynamicPricing: boolean
  autoUpdate: boolean
  emailAlerts: boolean
  lowStockAlerts: boolean
  minPrice: number
  maxIncrease: number
}

export interface PricingFactors {
  season: number
  demand: number
  inventory: number
  sensitivity: number
}

export interface CartItem {
  product: Product
  quantity: number
}

export interface Order {
  id: string
  createdAt: string
  items: CartItem[]
  subtotal: number
  discount: number
  shippingFee: number
  totalAmount: number
  customerName: string
  phone: string
  email: string
  address: string
  notes?: string
  paymentMethod: 'cod' | 'vietqr' | 'momo'
  status: 'Chờ xác nhận' | 'Đang giao' | 'Đã hoàn thành' | 'Đã hủy'
}

export interface Review {
  id: string
  productId: string
  author: string
  rating: number
  date: string
  comment: string
}

export interface UserProfile {
  id?: number
  name: string
  email: string
  phone: string
  address: string
  role?: 'customer' | 'admin'
}
