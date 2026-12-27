// Gọi backend FastAPI (cùng tên miền khi deploy; khi chạy `npm run dev` Vite chuyển /api sang localhost:8000)
import type { Order, Product, Review, UserProfile } from './types'

const TOKEN_KEY = 'shopmart-token'
export const getToken = () => localStorage.getItem(TOKEN_KEY)
export const setToken = (t: string | null) => (t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY))

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function req<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  const t = getToken()
  if (t) headers.Authorization = `Bearer ${t}`
  const res = await fetch(path, { ...init, headers: { ...headers, ...(init.headers as Record<string, string>) } })
  if (!res.ok) {
    let msg = `Lỗi ${res.status}`
    try {
      const j = await res.json()
      msg = typeof j.detail === 'string' ? j.detail : Array.isArray(j.detail) ? 'Dữ liệu nhập chưa hợp lệ' : msg
    } catch {
      /* không phải JSON */
    }
    if (res.status === 401) setToken(null)
    throw new ApiError(res.status, msg)
  }
  return res.json() as Promise<T>
}

const post = <T>(path: string, body?: unknown) => req<T>(path, { method: 'POST', body: body ? JSON.stringify(body) : undefined })
const patch = <T>(path: string, body: unknown) => req<T>(path, { method: 'PATCH', body: JSON.stringify(body) })

export interface Certificate {
  world: 'stat' | 'jump' | 'trend'
  mean_Z: number
  delta_EL: number
  tau_n: number
  p_holm: number
  certified: boolean
  profit_v5: number
  profit_fixed: number
}

export interface CategoryModel {
  category: number
  label: string
  n_series: number
  n_obs: number
  gamma_naive: number
  gamma: number
  gamma_CI: [number, number]
  theta_DML: number
  theta_DML_CI: [number, number]
  dml_agrees: boolean
  A_d: [number, number]
  certificate: Certificate[]
  certified: boolean
  delta_V4: number
  delta_V5: number
  delta_DML: number
  noise_cv?: number
  sensitivity?: { case: 'dml' | 'k40' | 'k60'; certified: boolean; worst: number }[]
  mode: 'hoc' | 'gia_co_dinh'
  direction: string
}

export interface ModelMeta {
  meta: {
    version: string
    built_at: string
    source: string
    synthetic: boolean
    n_series: number
    n_days: number
    n_rows: number
    date_from: string
    date_to: string
    k_cost: number
    alpha: number
    boot_B: number
    cert_seeds?: [number, number]
    theta_DML_all: [number, number]
    stockout_day_share: number
    price_note: string
  }
  dates: string[]
  categories: CategoryModel[]
  daily: { sales: number[]; demand: number[]; stockout_share: number[]; mean_discount: number[] }
}

export interface ProductHistory {
  dates: string[]
  sales: number[]
  demand: number[]
  discount: number[]
  stockout_hours: number[]
}

export interface WhatIf {
  delta: number
  Q: number
  critical_ratio: number
  expected_demand: number
  expected_sales: number
  expected_profit_rel: number
  profit_at_list: number
  inside_A_d: boolean
  price: number
}

export interface PriceChangeRow {
  id: number
  productId: string
  name: string
  oldPrice: number
  newPrice: number
  oldRatio: number
  newRatio: number
  oldStock: number
  newStock: number
  source: string
  at: string
}

export interface UndoInfo {
  batch: string | null
  count: number
  label: string
}

export interface Clearance {
  stock: number
  days: number
  delta: number
  price: number
  inside_A_d: boolean
  gamma_used: number
  path: { day: number; weekday: number; price: number; delta: number; sold: number; left: number }[]
  revenue: number
  revenue_list: number
  waste: number
  waste_list: number
}

export interface Learned {
  category: number
  label: string
  lines: number
  units: number
  need: number
  levels: number
  ready: boolean
  prior: number
  prior_CI: [number, number]
  post: number
  post_CI: [number, number]
  delta_now: number
  delta_new: number
}

export interface ModelRunRow {
  version: string
  builtAt: string
  at: string
  summary: { label: string; delta: number; certified: boolean; gamma: number }[]
}

export interface WebDaily {
  days: { date: string; orders: number; units: number; revenue: number }[]
  vouchers: { code: string; uses: number; discount: number }[]
}

type AuthOut = { token: string; user: UserProfile }

export const api = {
  meta: () => req<ModelMeta>('/api/meta'),
  products: () => req<Product[]>('/api/products'),
  history: (id: string) => req<ProductHistory>(`/api/products/${encodeURIComponent(id)}/history`),
  whatif: (id: string, delta: number) => req<WhatIf>(`/api/v5/whatif?product=${encodeURIComponent(id)}&delta=${delta}`),
  curve: (id: string) => req<WhatIf[]>(`/api/v5/curve?product=${encodeURIComponent(id)}`),
  reviews: () => req<Review[]>('/api/reviews'),
  addReview: (productId: string, rating: number, comment: string) => post<Review>('/api/reviews', { productId, rating, comment }),

  register: (b: { name: string; email: string; password: string; phone?: string; address?: string }) => post<AuthOut>('/api/auth/register', b),
  login: (email: string, password: string) => post<AuthOut>('/api/auth/login', { email, password }),
  me: () => req<UserProfile>('/api/auth/me'),

  placeOrder: (b: {
    items: { productId: string; quantity: number }[]
    customerName: string
    phone: string
    email: string
    address: string
    notes?: string
    paymentMethod: string
    voucher?: string | null
  }) => post<Order>('/api/orders', b),
  myOrders: () => req<Order[]>('/api/orders/mine'),

  adminOrders: () => req<Order[]>('/api/admin/orders'),
  setOrderStatus: (code: string, status: string) => patch<Order>(`/api/admin/orders/${encodeURIComponent(code)}`, { status }),
  applyV5: (id: string) => post<Product>(`/api/admin/products/${encodeURIComponent(id)}/apply-v5`),
  applyV5All: () => post<Product[]>('/api/admin/apply-v5-all'),
  patchProduct: (id: string, b: { current?: number; stock?: number; status?: string }) =>
    patch<Product>(`/api/admin/products/${encodeURIComponent(id)}`, b),
  setLot: (id: string, days: number | null) =>
    req<Product>(`/api/admin/products/${encodeURIComponent(id)}/lot`, { method: 'PUT', body: JSON.stringify({ days }) }),
  clearance: (id: string, stock: number, days: number) =>
    req<Clearance>(`/api/admin/products/${encodeURIComponent(id)}/clearance?stock=${stock}&days=${days}`),
  learning: () => req<Learned[]>('/api/admin/learning'),
  modelRuns: () => req<ModelRunRow[]>('/api/admin/model-runs'),
  webDaily: () => req<WebDaily>('/api/admin/daily'),
  undoInfo: () => req<UndoInfo>('/api/admin/undo'),
  undo: (batch: string) => post<Product[]>('/api/admin/undo', { batch }),
  priceHistory: () => req<PriceChangeRow[]>('/api/admin/price-history'),
  stats: () => req<{ orders: number; revenue: number; customers: number }>('/api/admin/stats'),
}
