import { useEffect, useMemo, useState } from 'react'
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Bell,
  Check,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Download,
  Ellipsis,
  FileBarChart,
  Gauge,
  House,
  Leaf,
  Menu,
  Package,
  Pencil,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Trash2,
  TrendingUp,
  X,
  Store,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import './App.css'
import './client.css'

// Types & Mock Data
import type {
  Page,
  ClientPage,
  Category,
  Product,
  SettingsData,
  CartItem,
  Order,
  Review,
  UserProfile,
} from './types'
import { money, vouchers } from './data/mockData'
import { api, getToken, setToken, type ModelMeta } from './api'
import { PricingV5 } from './components/admin/PricingV5'

// Danh mục = các nhóm hàng có trong dữ liệu thật (cập nhật mỗi lần App render từ danh sách sản phẩm)
let categories: Category[] = []

// Client Components
import { ClientHeader } from './components/client/ClientHeader'
import { StoreHome } from './components/client/StoreHome'
import { StoreCatalog } from './components/client/StoreCatalog'
import { ProductDetailModal } from './components/client/ProductDetailModal'
import { CartDrawer } from './components/client/CartDrawer'
import { CheckoutModal } from './components/client/CheckoutModal'
import { OrderSuccessModal } from './components/client/OrderSuccessModal'
import { AuthModal } from './components/client/AuthModal'
import { UserOrdersModal } from './components/client/UserOrdersModal'
import { WishlistModal } from './components/client/WishlistModal'
import { ClientFooter } from './components/client/ClientFooter'

const nav: { id: Page; label: string; icon: typeof House }[] = [
  { id: 'overview', label: 'Tổng quan', icon: House },
  { id: 'orders', label: 'Đơn hàng', icon: ShoppingBag },
  { id: 'pricing', label: 'Định giá động', icon: Tag },
  { id: 'products', label: 'Sản phẩm', icon: Package },
  { id: 'reports', label: 'Báo cáo', icon: FileBarChart },
  { id: 'settings', label: 'Cài đặt', icon: Settings },
  { id: 'help', label: 'Trợ giúp', icon: CircleHelp },
]


const initials = (name?: string) =>
  (name ?? 'QT')
    .split(' ')
    .filter(Boolean)
    .slice(-2)
    .map((w) => w[0]?.toUpperCase())
    .join('')

function stored<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key)
    return v ? (JSON.parse(v) as T) : fallback
  } catch {
    return fallback
  }
}

function App() {
  // Global view switcher: 'client' (Customer Storefront) vs 'admin' (Dashboard)
  const [viewMode, setViewMode] = useState<'client' | 'admin'>('client')

  // Dữ liệu cửa hàng lấy từ backend (sản phẩm = chuỗi bán thật FRN-50K)
  const [items, setItems] = useState<Product[]>([])
  const [loadError, setLoadError] = useState('')
  const [orders, setOrders] = useState<Order[]>([])
  const [reviews, setReviews] = useState<Review[]>([])
  const [cart, setCart] = useState<CartItem[]>(() => stored('shopmart-cart', []))
  const [wishlist, setWishlist] = useState<string[]>(() => stored('shopmart-wishlist', ['SM-2401', 'SM-2403']))
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null)

  // Admin state
  const [page, setPage] = useState<Page>('overview')
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('Tất cả')
  const [stock, setStock] = useState('Tất cả tồn kho')
  const [toast, setToast] = useState('')
  const [modal, setModal] = useState<'add' | 'edit' | 'detail' | null>(null)
  const [selected, setSelected] = useState<Product | null>(null)
  const [mobile, setMobile] = useState(false)
  const [notice, setNotice] = useState(false)
  const [account, setAccount] = useState(false)
  const [period, setPeriod] = useState('Toàn bộ 90 ngày')
  const [faq, setFaq] = useState(0)
  const [settings, setSettings] = useState<SettingsData>(() =>
    stored('shopmart-settings', {
      storeName: 'ShopMart',
      email: 'support@shopmart.vn',
      phone: '0123 456 789',
      dynamicPricing: true,
      autoUpdate: false,
      emailAlerts: true,
      lowStockAlerts: true,
      minPrice: 100000,
      maxIncrease: 15,
    })
  )

  // Client UI state
  const [clientPage, setClientPage] = useState<ClientPage>('home')
  const [clientSearchQuery, setClientSearchQuery] = useState('')
  const [clientCategory, setClientCategory] = useState('Tất cả')
  const [detailProduct, setDetailProduct] = useState<Product | null>(null)
  const [isCartOpen, setIsCartOpen] = useState(false)
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false)
  const [checkoutVoucher, setCheckoutVoucher] = useState<typeof vouchers[0] | null>(null)
  const [lastPlacedOrder, setLastPlacedOrder] = useState<Order | null>(null)
  const [isAuthOpen, setIsAuthOpen] = useState(false)
  const [isOrdersOpen, setIsOrdersOpen] = useState(false)
  const [isWishlistOpen, setIsWishlistOpen] = useState(false)

  // Nạp dữ liệu thật + phiên đăng nhập
  const reloadProducts = () =>
    api
      .products()
      .then((p) => {
        setItems(p)
        setLoadError('')
      })
      .catch((e) => setLoadError(e.message))
  useEffect(() => {
    reloadProducts()
    api.reviews().then(setReviews).catch(() => undefined)
    if (getToken())
      api
        .me()
        .then(setCurrentUser)
        .catch(() => setToken(null))
  }, [])
  useEffect(() => {
    if (!currentUser) {
      setOrders([])
      return
    }
    const load = currentUser.role === 'admin' && viewMode === 'admin' ? api.adminOrders : api.myOrders
    load()
      .then(setOrders)
      .catch(() => undefined)
  }, [currentUser, viewMode])
  useEffect(() => {
    localStorage.setItem('shopmart-cart', JSON.stringify(cart))
  }, [cart])
  useEffect(() => {
    localStorage.setItem('shopmart-wishlist', JSON.stringify(wishlist))
  }, [wishlist])
  useEffect(() => {
    localStorage.setItem('shopmart-settings', JSON.stringify(settings))
  }, [settings])
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(''), 2800)
    return () => clearTimeout(t)
  }, [toast])

  // Filtered products for admin
  const filtered = useMemo(
    () =>
      items.filter(
        (p) =>
          `${p.name} ${p.id} ${p.category}`.toLowerCase().includes(query.toLowerCase()) &&
          (category === 'Tất cả' || p.category === category) &&
          (stock === 'Tất cả tồn kho' || (stock === 'Sắp hết' ? p.stock < 10 : p.stock >= 10))
      ),
    [items, query, category, stock]
  )

  const updateSettings = (next: SettingsData) => setSettings(next)

  const edit = (p?: Product) => {
    setSelected(p ?? null)
    setModal(p ? 'edit' : 'add')
  }

  // Sản phẩm là chuỗi dữ liệu thật nên không xóa hẳn — chỉ tạm ẩn khỏi cửa hàng
  const remove = async (p: Product) => {
    if (!confirm(`Tạm ẩn “${p.name}” khỏi cửa hàng?`)) return
    try {
      const np = await api.patchProduct(p.id, { status: 'Tạm ẩn' })
      setItems((all: Product[]) => all.map((x) => (x.id === p.id ? np : x)))
      setToast('Đã tạm ẩn sản phẩm')
    } catch (e) {
      setToast((e as Error).message)
    }
  }

  const exportCsv = () => {
    const rows = [
      ['Mã', 'Sản phẩm', 'Nhóm hàng', 'Giá niêm yết', 'Giá hiện tại', 'Giá V5', 'Đặt hàng Q (V5)', 'Tồn kho', 'Bán 90 ngày'],
      ...items.map((p: Product) => [
        p.id,
        p.name,
        p.category,
        p.base,
        p.current,
        p.v5?.price ?? '',
        p.v5 ? Math.round(p.v5.Q) : '',
        p.stock,
        p.sales90 ?? '',
      ]),
    ]
    const blob = new Blob(
      ['\ufeff' + rows.map((r) => r.map((v) => `"${String(v).replaceAll('"', '""')}"`).join(',')).join('\n')],
      { type: 'text/csv;charset=utf-8' }
    )
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'shopmart-bao-cao.csv'
    a.click()
    URL.revokeObjectURL(a.href)
    setToast('Đã xuất dữ liệu báo cáo')
  }

  // Cart operations
  const handleAddToCart = (product: Product, quantity = 1) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.product.id === product.id)
      if (existing) {
        return prev.map((i) =>
          i.product.id === product.id
            ? { ...i, quantity: Math.min(product.stock, i.quantity + quantity) }
            : i
        )
      }
      return [...prev, { product, quantity }]
    })
    setToast(`Đã thêm “${product.name}” vào giỏ hàng`)
  }

  const handleUpdateCartQty = (productId: string, quantity: number) => {
    setCart((prev) =>
      prev.map((i) => (i.product.id === productId ? { ...i, quantity } : i))
    )
  }

  const handleRemoveCartItem = (productId: string) => {
    setCart((prev) => prev.filter((i) => i.product.id !== productId))
    setToast('Đã xóa sản phẩm khỏi giỏ')
  }

  // Wishlist operations
  const handleToggleWishlist = (product: Product) => {
    setWishlist((prev) => {
      const exists = prev.includes(product.id)
      if (exists) {
        setToast(`Đã bỏ “${product.name}” khỏi yêu thích`)
        return prev.filter((id) => id !== product.id)
      } else {
        setToast(`Đã thêm “${product.name}” vào yêu thích`)
        return [...prev, product.id]
      }
    })
  }

  // Checkout & Order Placement
  const handleStartCheckout = (appliedVoucher: typeof vouchers[0] | null) => {
    if (!currentUser) {
      setIsCartOpen(false)
      setIsAuthOpen(true)
      setToast('Vui lòng đăng nhập hoặc đăng ký để đặt hàng')
      return
    }
    setCheckoutVoucher(appliedVoucher)
    setIsCartOpen(false)
    setIsCheckoutOpen(true)
  }

  // Đơn hàng gửi lên server: giá, tổng tiền và tồn kho được tính lại và lưu trong cơ sở dữ liệu
  const handlePlaceOrder = async (order: Order) => {
    try {
      const saved = await api.placeOrder({
        items: order.items.map((i) => ({ productId: i.product.id, quantity: i.quantity })),
        customerName: order.customerName,
        phone: order.phone,
        email: order.email,
        address: order.address,
        notes: order.notes,
        paymentMethod: order.paymentMethod,
        voucher: checkoutVoucher?.code ?? null,
      })
      setOrders((prev) => [saved, ...prev])
      setCart([])
      setIsCheckoutOpen(false)
      setLastPlacedOrder(saved)
      setToast(`Đặt hàng thành công! Mã đơn: ${saved.id}`)
      reloadProducts()
    } catch (e) {
      setIsCheckoutOpen(false)
      setToast((e as Error).message)
      reloadProducts()
    }
  }

  // Add review
  const handleAddReview = async (newReview: Review) => {
    if (!currentUser) {
      setIsAuthOpen(true)
      setToast('Đăng nhập để gửi đánh giá')
      return
    }
    try {
      const saved = await api.addReview(newReview.productId, newReview.rating, newReview.comment)
      setReviews((prev) => [saved, ...prev])
      reloadProducts()
      setToast('Cảm ơn bạn đã gửi đánh giá sản phẩm!')
    } catch (e) {
      setToast((e as Error).message)
    }
  }

  // Chỉ tài khoản quản trị (ADMIN_EMAIL trên server) mới vào được trang quản trị
  const switchToAdmin = () => {
    if (currentUser?.role === 'admin') setViewMode('admin')
    else {
      setIsAuthOpen(true)
      setToast('Trang quản trị cần đăng nhập bằng tài khoản quản trị')
    }
  }

  // Quick buy now
  const handleBuyNow = (product: Product, quantity = 1) => {
    handleAddToCart(product, quantity)
    setDetailProduct(null)
    setIsCheckoutOpen(true)
  }

  categories = [...new Set(items.map((p) => p.category))].sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }))
  const title = nav.find((x) => x.id === page)?.label

  // =========================================================================
  // VIEW MODE: CLIENT (CUSTOMER PORTAL)
  // =========================================================================
  if (viewMode === 'client') {
    const wishlistProducts = items.filter((p) => wishlist.includes(p.id))

    return (
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
        {/* Client Header */}
        <ClientHeader
          currentPage={clientPage}
          setCurrentPage={setClientPage}
          cartCount={cart.reduce((sum, item) => sum + item.quantity, 0)}
          wishlistCount={wishlist.length}
          openCart={() => setIsCartOpen(true)}
          openWishlist={() => setIsWishlistOpen(true)}
          openAuth={() => setIsAuthOpen(true)}
          openOrders={() => setIsOrdersOpen(true)}
          user={currentUser}
          logout={() => {
            setToken(null)
            setCurrentUser(null)
            setToast('Đã đăng xuất tài khoản')
          }}
          onSwitchToAdmin={switchToAdmin}
          searchQuery={clientSearchQuery}
          setSearchQuery={setClientSearchQuery}
        />

        {/* Client Main Body */}
        <main className="client-main" style={{ flex: 1, width: '100%' }}>
          {loadError && (
            <div className="v5-alert" style={{ margin: '16px' }}>
              Không tải được dữ liệu cửa hàng: {loadError}
            </div>
          )}
          {clientPage === 'home' && (
            <StoreHome
              products={items}
              selectedCategory={clientCategory}
              setSelectedCategory={setClientCategory}
              onQuickView={(p) => setDetailProduct(p)}
              onAddToCart={(p) => handleAddToCart(p, 1)}
              wishlistIds={wishlist}
              onToggleWishlist={handleToggleWishlist}
              setCurrentPage={setClientPage}
            />
          )}

          {clientPage === 'catalog' && (
            <StoreCatalog
              products={items}
              searchQuery={clientSearchQuery}
              setSearchQuery={setClientSearchQuery}
              onQuickView={(p) => setDetailProduct(p)}
              onAddToCart={(p) => handleAddToCart(p, 1)}
              wishlistIds={wishlist}
              onToggleWishlist={handleToggleWishlist}
              initialCategory={clientCategory}
            />
          )}

          {clientPage === 'bestsellers' && (
            <StoreCatalog
              products={items.filter((p) => p.badge === 'Bán chạy' || p.current < p.base || p.stock < 15)}
              searchQuery={clientSearchQuery}
              setSearchQuery={setClientSearchQuery}
              onQuickView={(p) => setDetailProduct(p)}
              onAddToCart={(p) => handleAddToCart(p, 1)}
              wishlistIds={wishlist}
              onToggleWishlist={handleToggleWishlist}
              initialCategory="Tất cả"
            />
          )}

          {clientPage === 'recommended' && (
            <div>
              <div
                style={{
                  background: 'linear-gradient(135deg, #174b35 0%, #0d2e20 100%)',
                  padding: '36px 38px',
                  borderRadius: '14px',
                  color: '#fff',
                  marginBottom: '28px',
                }}
              >
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', color: '#cbe4d0', fontSize: '12px', fontWeight: 700, letterSpacing: '1px' }}>
                  <Sparkles size={16} /> THUẬT TOÁN ĐỀ XUẤT NCKH
                </div>
                <h1 style={{ fontFamily: 'var(--serif)', fontSize: '36px', margin: '10px 0 8px' }}>
                  Gợi ý Tối ưu dành cho bạn
                </h1>
                <p style={{ maxWidth: '640px', color: '#bcd0c1', fontSize: '14.5px', lineHeight: 1.6, margin: 0 }}>
                  Danh sách sản phẩm được chọn lọc dựa trên mô hình định giá động (Dynamic Pricing) và độ phù hợp sở thích của người dùng trong hệ thống ShopMart.
                </p>
              </div>

              <StoreCatalog
                products={items}
                searchQuery={clientSearchQuery}
                setSearchQuery={setClientSearchQuery}
                onQuickView={(p) => setDetailProduct(p)}
                onAddToCart={(p) => handleAddToCart(p, 1)}
                wishlistIds={wishlist}
                onToggleWishlist={handleToggleWishlist}
                initialCategory="Tất cả"
              />
            </div>
          )}
        </main>

        {/* Client Footer */}
        <ClientFooter
          setCurrentPage={setClientPage}
          onSwitchToAdmin={switchToAdmin}
        />

        {/* Client Modals & Drawers */}
        {detailProduct && (
          <ProductDetailModal
            product={detailProduct}
            onClose={() => setDetailProduct(null)}
            onAddToCart={(p, qty) => handleAddToCart(p, qty)}
            onBuyNow={handleBuyNow}
            isWishlisted={wishlist.includes(detailProduct.id)}
            onToggleWishlist={handleToggleWishlist}
            reviews={reviews}
            onAddReview={handleAddReview}
            relatedProducts={items.filter((p) => p.category === detailProduct.category && p.id !== detailProduct.id)}
            onSelectProduct={(p) => setDetailProduct(p)}
          />
        )}

        <CartDrawer
          isOpen={isCartOpen}
          onClose={() => setIsCartOpen(false)}
          items={cart}
          onUpdateQty={handleUpdateCartQty}
          onRemoveItem={handleRemoveCartItem}
          onCheckout={handleStartCheckout}
        />

        <CheckoutModal
          isOpen={isCheckoutOpen}
          onClose={() => setIsCheckoutOpen(false)}
          items={cart}
          voucher={checkoutVoucher}
          user={currentUser}
          onPlaceOrder={handlePlaceOrder}
        />

        <OrderSuccessModal
          order={lastPlacedOrder}
          onClose={() => setLastPlacedOrder(null)}
          onViewOrders={() => setIsOrdersOpen(true)}
        />

        <AuthModal
          isOpen={isAuthOpen}
          onClose={() => setIsAuthOpen(false)}
          onLoginSuccess={(u) => {
            setCurrentUser(u)
            setToast(`Chào mừng ${u.name} trở lại!`)
          }}
        />

        <UserOrdersModal
          isOpen={isOrdersOpen}
          onClose={() => setIsOrdersOpen(false)}
          orders={orders}
          onAddToCart={(p) => handleAddToCart(p, 1)}
        />

        <WishlistModal
          isOpen={isWishlistOpen}
          onClose={() => setIsWishlistOpen(false)}
          wishlistProducts={wishlistProducts}
          onAddToCart={(p) => handleAddToCart(p, 1)}
          onRemoveWishlist={handleToggleWishlist}
        />

        {toast && (
          <div className="toast">
            <span>
              <Check size={15} />
            </span>
            {toast}
            <button onClick={() => setToast('')} aria-label="Đóng">
              <X size={15} />
            </button>
          </div>
        )}
      </div>
    )
  }

  // =========================================================================
  // VIEW MODE: ADMIN (THÙY ANH'S DASHBOARD PRESERVED & ENHANCED)
  // =========================================================================
  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobile ? 'sidebar-open' : ''}`}>
        <button className="brand" onClick={() => setPage('overview')}>
          <span className="brand-mark">
            <ShoppingBag size={21} />
          </span>
          <span className="brand-name">
            Shop<span>Mart</span>
            <small>PRICING STUDIO</small>
          </span>
        </button>

        {/* Switch to Client Storefront button */}
        <div style={{ padding: '0 12px 14px' }}>
          <button
            onClick={() => setViewMode('client')}
            style={{
              width: '100%',
              background: '#235a3f',
              border: '1px solid rgba(255, 255, 255, 0.2)',
              borderRadius: '6px',
              padding: '9px 12px',
              color: '#fff',
              fontSize: '12.5px',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              transition: 'background 0.2s',
            }}
          >
            <Store size={15} /> 🛍️ Xem Cửa hàng Khách
          </button>
        </div>

        <div className="side-caption">KHÔNG GIAN QUẢN TRỊ</div>
        <nav className="side-nav">
          {nav.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              className={`nav-item ${page === id ? 'active' : ''}`}
              onClick={() => {
                setPage(id)
                setMobile(false)
              }}
            >
              <Icon size={18} />
              <span>{label}</span>
              {id === 'orders' && orders.length > 0 && (
                <span
                  style={{
                    marginLeft: 'auto',
                    background: '#bd5338',
                    color: '#fff',
                    borderRadius: '10px',
                    padding: '1px 6px',
                    fontSize: '10px',
                    fontWeight: 700,
                  }}
                >
                  {orders.length}
                </span>
              )}
              {page === id && <i className="active-mark" />}
            </button>
          ))}
        </nav>

        <section className="side-channels">
          <div className="channel-heading">
            KÊNH BÁN HÀNG <ChevronDown size={13} />
          </div>
          <button
            className="channel-item selected"
            onClick={() => setToast('Bạn đang quản lý ShopMart')}
          >
            <ShoppingBag size={15} />
            <span>ShopMart (Chính)</span>
            <i />
          </button>
          <button
            className="channel-item"
            onClick={() => setToast('Kênh tích hợp sẽ sớm khả dụng')}
          >
            <ArrowRight size={15} />
            <span>Tích hợp khác</span>
          </button>
        </section>

        <div className="sidebar-bottom">
          <div className="system-status">
            <i className="status-dot" />
            Hệ thống hoạt động{' '}
            <span className="status-check">
              <Check size={12} />
            </span>
          </div>
          <div className="upgrade-card">
            <span>
              <Sparkles size={13} /> NÂNG CẤP NGAY
            </span>
            <p>Mở khóa thêm tính năng mạnh mẽ hơn.</p>
            <button onClick={() => setToast('Gói nâng cấp ShopMart sắp ra mắt')}>
              Tìm hiểu thêm <ArrowRight size={13} />
            </button>
          </div>
        </div>
      </aside>

      <div className="workspace">
        <header className="topbar">
          <button
            className="icon-button mobile-menu"
            onClick={() => setMobile(!mobile)}
            aria-label="Mở menu"
          >
            <Menu size={19} />
          </button>
          <div className="crumb">
            <span>ShopMart</span>
            <ChevronRight size={14} />
            <b>{title}</b>
          </div>

          <label className="global-search">
            <Search size={16} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm sản phẩm, đơn hàng, khách hàng..."
            />
            <kbd>⌘ K</kbd>
          </label>

          <div className="top-actions">
            <button
              onClick={() => setViewMode('client')}
              className="button button-outline"
              style={{ height: '34px', fontSize: '12px' }}
            >
              <Store size={14} /> Xem Cửa hàng
            </button>

            <div className="popover-wrap">
              <button
                className="icon-button notification-button"
                aria-label="Thông báo"
                onClick={() => setNotice(!notice)}
              >
                <Bell size={18} />
                <i />
              </button>
              {notice && (
                <div className="popover notification-popover">
                  <b>Thông báo mới</b>
                  <p>{orders.length} đơn hàng được đặt từ khách</p>
                  <p>5 sản phẩm sắp hết hàng</p>
                  <button
                    className="text-action"
                    onClick={() => {
                      setPage('orders')
                      setNotice(false)
                    }}
                  >
                    Xem đơn hàng <ArrowRight size={14} />
                  </button>
                </div>
              )}
            </div>

            <span className="top-divider" />

            <div className="popover-wrap">
              <button
                className="profile-button"
                onClick={() => setAccount(!account)}
              >
                <span className="profile-avatar">{initials(currentUser?.name)}</span>
                <span className="profile-copy">
                  <b>{currentUser?.name ?? 'Quản trị viên'}</b>
                  <small>Quản trị viên</small>
                </span>
                <ChevronDown size={14} />
              </button>
              {account && (
                <div className="popover account-popover">
                  <b>{currentUser?.name ?? 'Quản trị viên'}</b>
                  <small>{currentUser?.email}</small>
                  <button
                    onClick={() => {
                      setPage('settings')
                      setAccount(false)
                    }}
                  >
                    <Settings size={15} /> Cài đặt tài khoản
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="main-content" key={page}>
          {page === 'overview' && (
            <Overview go={setPage} products={items} orders={orders} userName={currentUser?.name ?? 'Quản trị viên'} />
          )}

          {page === 'orders' && (
            <AdminOrdersView
              orders={orders}
              onUpdateStatus={async (orderId, status) => {
                try {
                  const o = await api.setOrderStatus(orderId, status)
                  setOrders((prev) => prev.map((x) => (x.id === orderId ? o : x)))
                  if (status === 'Đã hủy') reloadProducts()
                  setToast(`Đã cập nhật đơn ${orderId} sang trạng thái “${status}”`)
                } catch (e) {
                  setToast((e as Error).message)
                }
              }}
            />
          )}

          {page === 'products' && (
            <>
              <Products
                products={filtered}
                total={items.length}
                category={category}
                setCategory={setCategory}
                stock={stock}
                setStock={setStock}
                edit={edit}
                detail={(p) => {
                  setSelected(p)
                  setModal('detail')
                }}
                remove={remove}
              />
            </>
          )}

          {page === 'pricing' && (
            <PricingV5 products={items} onProducts={setItems} toast={setToast} />
          )}

          {page === 'reports' && (
            <Reports
              period={period}
              setPeriod={setPeriod}
              products={items}
              orders={orders}
              exportCsv={exportCsv}
            />
          )}

          {page === 'settings' && (
            <SettingsPage
              settings={settings}
              setSettings={updateSettings}
              save={() => setToast('Cài đặt đã được lưu')}
            />
          )}

          {page === 'help' && <Help faq={faq} setFaq={setFaq} toast={setToast} />}
        </main>

        <footer className="page-footer">
          <span>© 2026 ShopMart Pricing Studio</span>
          <span>
            <i className="footer-pulse" /> Dữ liệu cập nhật vừa xong
          </span>
        </footer>
      </div>

      {modal && (
        <ProductModal
          mode={modal}
          product={selected}
          close={() => setModal(null)}
          edit={() => setModal('edit')}
          save={async (p) => {
            if (modal !== 'edit') {
              setToast('Danh sách sản phẩm lấy từ dữ liệu thật FRN-50K nên không thêm tay được')
              setModal(null)
              return
            }
            try {
              const np = await api.patchProduct(p.id, { current: p.current, stock: p.stock, status: p.status })
              setItems((all: Product[]) => all.map((x) => (x.id === p.id ? np : x)))
              setToast('Đã cập nhật sản phẩm')
            } catch (e) {
              setToast((e as Error).message)
            }
            setModal(null)
          }}
        />
      )}

      {toast && (
        <div className="toast">
          <span>
            <Check size={15} />
          </span>
          {toast}
          <button onClick={() => setToast('')} aria-label="Đóng">
            <X size={15} />
          </button>
        </div>
      )}
    </div>
  )
}

// =========================================================================
// ADMIN COMPONENTS
// =========================================================================

function Heading({
  title,
  description,
  action,
}: {
  eyebrow?: string
  title: React.ReactNode
  description: string
  action?: React.ReactNode
}) {
  return (
    <div className="page-heading">
      <div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action && <div className="heading-action">{action}</div>}
    </div>
  )
}

function Metric({
  label,
  value,
  change,
  icon: Icon,
  tone,
  note,
  trend,
  trendTone = 'green',
  down = false,
}: {
  label: string
  value: string
  change: string
  icon: typeof TrendingUp
  tone: string
  note: string
  trend?: number[]
  trendTone?: 'green' | 'orange' | 'red'
  down?: boolean
}) {
  return (
    <div className="metric-card">
      <div className="metric-top">
        <span className="font-sans">{label}</span>
        <i className={`metric-icon ${tone}`}>
          <Icon size={18} />
        </i>
      </div>
      <div className="metric-value font-number font-bold">{value}</div>
      <div className="metric-bottom">
        <b className={down ? 'negative' : ''}>
          {down ? <ArrowDownRight size={14} /> : <ArrowUpRight size={14} />}
          {change}
        </b>
        <span>{note}</span>
      </div>
      {trend && trend.length > 1 && (
        <Sparkline label={label} values={trend} tone={trendTone} />
      )}
    </div>
  )
}

function Sparkline({
  label,
  values,
  tone,
}: {
  label: string
  values: number[]
  tone: 'green' | 'orange' | 'red'
}) {
  const min = Math.min(...values),
    range = Math.max(...values) - min || 1
  const points = values.map(
    (value, index) =>
      `${(index / (values.length - 1)) * 120},${23 - ((value - min) / range) * 17}`
  )
  const line = `M${points.join(' L')}`
  return (
    <svg
      className={`metric-sparkline ${tone}`}
      viewBox="0 0 120 30"
      preserveAspectRatio="none"
      role="img"
      aria-label={`${label}: xu hướng ${tone === 'red' ? 'giảm' : 'tăng'}`}
    >
      <path className="spark-area" d={`${line} L120 30 L0 30 Z`} />
      <path className="spark-line" d={line} />
    </svg>
  )
}

function Overview({
  go,
  products,
  orders,
  userName,
}: {
  go: (p: Page) => void
  products: Product[]
  orders: Order[]
  userName: string
}) {
  const [meta, setMeta] = useState<ModelMeta | null>(null)
  useEffect(() => {
    api.meta().then(setMeta).catch(() => undefined)
  }, [])
  const valid = orders.filter((o) => o.status !== 'Đã hủy')
  const revenue = valid.reduce((s, o) => s + o.totalAmount, 0)
  const n = meta?.dates.length ?? 0
  const last = (arr: number[] | undefined, k: number) => (arr ? arr.slice(Math.max(0, arr.length - k)) : [])
  const trend = meta
    ? meta.dates.slice(-28).map((d, i) => ({
        d: d.slice(5),
        rev: last(meta.daily.sales, 28)[i],
        price: last(meta.daily.demand, 28)[i],
      }))
    : []
  const sum = (a: number[]) => a.reduce((x, y) => x + y, 0)
  const wk = meta ? sum(last(meta.daily.sales, 7)) : 0
  const prevWk = meta ? sum(meta.daily.sales.slice(n - 14, n - 7)) : 0
  const lostShare = meta ? 1 - sum(meta.daily.sales) / Math.max(sum(meta.daily.demand), 1e-9) : 0
  const recs = [...products]
    .filter((p) => p.v5)
    .sort((a, b) => Math.abs(b.v5!.price / b.current - 1) - Math.abs(a.v5!.price / a.current - 1))
    .slice(0, 3)
  const hello = new Date().getHours() < 11 ? 'Chào buổi sáng' : new Date().getHours() < 18 ? 'Chào buổi chiều' : 'Chào buổi tối'
  return (
    <>
      <section className="welcome-banner">
        <div className="welcome-copy">
          <h2 className="font-serif">
            {hello},
            <br />
            {userName}!
          </h2>
          <p className="font-sans">
            {meta
              ? `Model V5 đã dựng trên ${meta.meta.n_series} chuỗi bán thật (${meta.meta.date_from} → ${meta.meta.date_to}).`
              : 'Đang tải kết quả model V5…'}
          </p>
          <button className="button button-light font-sans" onClick={() => go('pricing')}>
            Xem khuyến nghị V5 <ArrowRight size={15} />
          </button>
        </div>
        <div className="banner-image" role="img" aria-label="Quầy hàng tươi" />
        <div className="banner-growth-note font-script">
          Đúng giá,
          <br />
          <em>đủ hàng</em>
          <span>✳</span>
        </div>
      </section>

      <section className="metrics-grid">
        <Metric
          label="Doanh thu đơn web"
          value={money(revenue)}
          change={`${valid.length} đơn`}
          icon={TrendingUp}
          tone="orange"
          note="không tính đơn hủy"
        />
        <Metric
          label="Bán thật 7 ngày cuối"
          value={Math.round(wk).toLocaleString('vi-VN')}
          change={prevWk ? `${(((wk / prevWk) - 1) * 100).toFixed(1).replace('.', ',')}%` : '–'}
          icon={ShoppingBag}
          tone="green"
          note="so với tuần trước (FRN-50K)"
          trend={last(meta?.daily.sales, 14)}
          down={wk < prevWk}
        />
        <Metric
          label="Ngày có hết hàng"
          value={meta ? `${(meta.meta.stockout_day_share * 100).toFixed(1).replace('.', ',')}%` : '–'}
          change={`${(lostShare * 100).toFixed(1).replace('.', ',')}%`}
          icon={Package}
          tone="gray"
          note="cầu bị mất (CDL-H)"
          trend={last(meta?.daily.stockout_share, 14).map((x) => x * 100)}
          trendTone="red"
          down
        />
        <Metric
          label="Nhóm được chứng nhận"
          value={meta ? `${meta.categories.filter((c) => c.certified).length}/${meta.categories.length}` : '–'}
          change={meta ? `θ = ${meta.meta.theta_DML_all[0].toFixed(2)}` : '–'}
          icon={Gauge}
          tone="brown"
          note="dùng giá học V5"
        />
      </section>

      <div className="overview-grid">
        <section className="panel trend-panel">
          <div className="panel-heading">
            <div>
              <h3>Bán thật và cầu khôi phục</h3>
            </div>
            <button className="select-button" onClick={() => go('pricing')}>
              28 ngày cuối <ChevronDown size={14} />
            </button>
          </div>
          <div className="chart-legend">
            <span>
              <i className="legend-dot revenue-dot" /> Bán thật
            </span>
            <span>
              <i className="legend-dot price-dot" /> Cầu khôi phục (V5)
            </span>
          </div>
          <div className="chart-area">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={trend} margin={{ top: 12, right: 4, bottom: 0, left: -18 }}>
                <defs>
                  <linearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10b981" stopOpacity={0.3} />
                    <stop offset="100%" stopColor="#10b981" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="priceFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#e6a14a" stopOpacity={0.19} />
                    <stop offset="100%" stopColor="#e6a14a" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#ebe9e0" strokeDasharray="3 5" vertical={false} />
                <XAxis dataKey="d" axisLine={false} tickLine={false} tick={{ fill: '#8b9086', fontSize: 11 }} interval={6} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#8b9086', fontSize: 10 }} />
                <Tooltip />
                <Area dataKey="price" name="Cầu khôi phục" stroke="#c58b45" strokeWidth={2} fill="url(#priceFill)" />
                <Area dataKey="rev" name="Bán thật" stroke="#2d6a4f" strokeWidth={2.5} fill="url(#fill)" />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <div className="chart-footnote">
            <span>
              <i className="footer-pulse" /> {meta ? `Model dựng lúc ${meta.meta.built_at.replace('T', ' ').slice(0, 16)}` : ''}
            </span>
            <button className="link-button" onClick={() => go('pricing')}>
              Phân tích chi tiết <ArrowRight size={14} />
            </button>
          </div>
        </section>

        <section className="panel recommendations-panel">
          <div className="recommend-heading">
            <div>
              <h3>Khuyến nghị V5</h3>
            </div>
            <button onClick={() => go('pricing')}>
              Xem tất cả <ArrowRight size={14} />
            </button>
          </div>
          {recs.map((p) => {
            const ch = (p.v5!.price / p.current - 1) * 100
            return (
              <div className="recommend-card" key={p.id}>
                <img src={p.image} alt="" />
                <div>
                  <b>{p.name}</b>
                  <p>
                    {Math.abs(ch) < 0.05 ? 'Giữ giá' : ch < 0 ? `Giảm ${(-ch).toFixed(1)}%` : `Tăng ${ch.toFixed(1)}%`} · đặt{' '}
                    {Math.round(p.v5!.Q)} đơn vị
                  </p>
                </div>
                <button className="round-arrow" onClick={() => go('pricing')} aria-label="Xem khuyến nghị">
                  <ArrowRight size={15} />
                </button>
              </div>
            )
          })}
        </section>
      </div>

      <div className="lower-grid">
        <section className="panel factors-panel">
          <div className="panel-heading">
            <div>
              <h3>Độ co giãn theo nhóm hàng</h3>
            </div>
            <button className="icon-button" onClick={() => go('pricing')}>
              <ArrowRight size={17} />
            </button>
          </div>
          <div className="factor-cards">
            {(meta?.categories ?? []).slice(0, 3).map((c) => (
              <div className="factor-card" key={c.category}>
                <div className="factor-label">
                  <b>{c.label}</b>
                  <span>γ {c.gamma.toFixed(2)}</span>
                </div>
                <div className={`factor-meter ${c.certified ? 'factor-green' : 'factor-orange'}`}>
                  <i style={{ width: `${Math.min(100, (Math.abs(c.gamma) / 4) * 100)}%` }} />
                </div>
                <small>
                  {c.certified ? `Giá học δ* = ${c.delta_V5.toFixed(2)}` : 'Chưa chứng nhận · giữ giá niêm yết'}
                </small>
              </div>
            ))}
          </div>
        </section>

        <section className="partner-banner">
          <div className="partner-copy">
            <h3>
              Mô hình V5,
              <br />
              dữ liệu thật.
            </h3>
            <p>Xem công thức và kết quả chứng nhận của từng nhóm hàng.</p>
            <button onClick={() => go('pricing')}>
              Mở trang mô hình <ArrowRight size={14} />
            </button>
          </div>
          <div className="partner-image" role="img" aria-label="Không gian xanh" />
        </section>
      </div>
    </>
  )
}

function AdminOrdersView({
  orders,
  onUpdateStatus,
}: {
  orders: Order[]
  onUpdateStatus: (orderId: string, status: Order['status']) => void
}) {
  return (
    <>
      <Heading
        title="Quản lý Đơn hàng"
        description={`Hệ thống ghi nhận ${orders.length} đơn hàng từ khách hàng trực tuyến.`}
      />
      <div className="table-panel">
        <div className="table-heading">
          <div>
            <h3>Danh sách đơn hàng</h3>
            <p>Đồng bộ thời gian thực từ giao diện mua hàng của khách.</p>
          </div>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>MÃ ĐƠN</th>
                <th>KHÁCH HÀNG</th>
                <th>SẢN PHẨM</th>
                <th>TỔNG TIỀN</th>
                <th>THANH TOÁN</th>
                <th>THỜI GIAN</th>
                <th>TRẠNG THÁI</th>
                <th>THAO TÁC</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id}>
                  <td>
                    <b>{o.id}</b>
                  </td>
                  <td>
                    <div>
                      <b>{o.customerName}</b>
                      <small style={{ display: 'block', color: '#888' }}>
                        {o.phone}
                      </small>
                    </div>
                  </td>
                  <td>{o.items.map((i) => `${i.product.name} (x${i.quantity})`).join(', ')}</td>
                  <td>
                    <b style={{ color: 'var(--forest)' }}>{money(o.totalAmount)}</b>
                  </td>
                  <td>
                    {o.paymentMethod === 'cod'
                      ? 'COD'
                      : o.paymentMethod === 'vietqr'
                      ? 'VietQR'
                      : 'MoMo'}
                  </td>
                  <td>{o.createdAt}</td>
                  <td>
                    <span
                      style={{
                        padding: '4px 8px',
                        borderRadius: '4px',
                        fontSize: '11px',
                        fontWeight: 600,
                        background:
                          o.status === 'Chờ xác nhận'
                            ? '#fff2db'
                            : o.status === 'Đang giao'
                            ? '#e1effc'
                            : '#e4f5e2',
                        color:
                          o.status === 'Chờ xác nhận'
                            ? '#9c6c1f'
                            : o.status === 'Đang giao'
                            ? '#1f649c'
                            : '#276f23',
                      }}
                    >
                      {o.status}
                    </span>
                  </td>
                  <td>
                    <select
                      value={o.status}
                      onChange={(e) =>
                        onUpdateStatus(o.id, e.target.value as Order['status'])
                      }
                      style={{
                        border: '1px solid #dcd7ca',
                        borderRadius: '4px',
                        padding: '4px 6px',
                        fontSize: '11px',
                        background: '#fff',
                        cursor: 'pointer',
                      }}
                    >
                      <option value="Chờ xác nhận">Chờ xác nhận</option>
                      <option value="Đang giao">Đang giao</option>
                      <option value="Đã hoàn thành">Đã hoàn thành</option>
                      <option value="Đã hủy">Đã hủy</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}

function Products({
  products,
  total,
  category,
  setCategory,
  stock,
  setStock,
  edit,
  detail,
  remove,
}: {
  products: Product[]
  total: number
  category: string
  setCategory: (v: string) => void
  stock: string
  setStock: (v: string) => void
  edit: (p?: Product) => void
  detail: (p: Product) => void
  remove: (p: Product) => void
}) {
  return (
    <>
      <Heading
        title="Sản phẩm"
        description={`${total} chuỗi cửa hàng × sản phẩm thật từ FreshRetailNet-50K.`}
        action={
          <span className="data-source-chip">
            <Leaf size={13} /> Dữ liệu bán thật FRN-50K
          </span>
        }
      />
      <div className="catalog-toolbar">
        <div className="category-tabs">
          <button
            className={category === 'Tất cả' ? 'current' : ''}
            onClick={() => setCategory('Tất cả')}
          >
            Tất cả <span>{total}</span>
          </button>
          {categories.map((c) => (
            <button
              key={c}
              className={category === c ? 'current' : ''}
              onClick={() => setCategory(c)}
            >
              {c}
            </button>
          ))}
        </div>
        <div className="catalog-filters">
          <label className="filter-select">
            <SlidersHorizontal size={15} />
            <select value={stock} onChange={(e) => setStock(e.target.value)}>
              <option>Tất cả tồn kho</option>
              <option>Sắp hết</option>
              <option>Còn nhiều</option>
            </select>
            <ChevronDown size={14} />
          </label>
          <button
            className="button button-outline"
            onClick={() => {
              setCategory('Tất cả')
              setStock('Tất cả tồn kho')
            }}
          >
            Đặt lại lọc
          </button>
        </div>
      </div>
      <div className="product-summary">
        <span>
          Hiển thị <b>{products.length}</b> trên tổng số sản phẩm
        </span>
        <span>
          <i className="status-dot" /> Giá được đồng bộ
        </span>
      </div>
      {products.length ? (
        <div className="product-grid">
          {products.map((p) => (
            <article className="product-card" key={p.id}>
              <button className="product-photo" onClick={() => detail(p)}>
                <img src={p.image} alt={p.name} loading="lazy" />
                <span className="product-category">{p.category}</span>
                <span className="quick-view">
                  <Search size={14} /> Xem chi tiết
                </span>
              </button>
              <div className="product-info">
                <div className="product-title-row">
                  <button className="product-name" onClick={() => detail(p)}>
                    {p.name}
                  </button>
                  <button
                    className="icon-button"
                    aria-label="Chỉnh sửa"
                    onClick={() => edit(p)}
                  >
                    <Ellipsis size={18} />
                  </button>
                </div>
                <div className="product-sku">MÃ {p.id}</div>
                <div className="price-pair">
                  <span>Giá hiện tại</span>
                  <b>{money(p.current)}</b>
                </div>
                <div className="product-bottom">
                  <span className={`stock-label ${p.stock < 10 ? 'stock-low' : ''}`}>
                    <i />
                    {p.stock < 10 ? `Còn ${p.stock}` : `Kho: ${p.stock}`}
                  </span>
                  <span>V5 {p.v5 ? money(p.v5.price) : '–'}</span>
                </div>
                <div className="product-actions">
                  <button onClick={() => edit(p)}>
                    <Pencil size={14} /> Chỉnh sửa
                  </button>
                  <button
                    className="danger-action"
                    onClick={() => remove(p)}
                    aria-label="Xóa sản phẩm"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <Package size={28} />
          <h3>Không tìm thấy sản phẩm</h3>
          <p>Thử đổi từ khóa tìm kiếm hoặc bộ lọc.</p>
          <button
            className="button button-outline"
            onClick={() => {
              setCategory('Tất cả')
              setStock('Tất cả tồn kho')
            }}
          >
            Xóa bộ lọc
          </button>
        </div>
      )}
      <div className="catalog-foot">
        Giá V5 = giá niêm yết × δ* do model V5 khuyến nghị (xem trang Định giá động).
        <span>{products.length} kết quả</span>
      </div>
    </>
  )
}

function Reports({
  period,
  setPeriod,
  products,
  orders,
  exportCsv,
}: {
  period: string
  setPeriod: (v: string) => void
  products: Product[]
  orders: Order[]
  exportCsv: () => void
}) {
  const [meta, setMeta] = useState<ModelMeta | null>(null)
  useEffect(() => {
    api.meta().then(setMeta).catch(() => undefined)
  }, [])
  const colors = ['#286747', '#87a083', '#c4b38b', '#a8b8a0', '#ded8c9', '#b5654a', '#6f8fa8', '#8a6d1f']
  const sum = (a: number[]) => a.reduce((x, y) => x + y, 0)
  const units = sum(products.map((p) => p.sales90 ?? 0))
  const byCat = categories.map((name) => ({
    name,
    units: sum(products.filter((p) => p.category === name).map((p) => p.sales90 ?? 0)),
  }))
  const data = byCat.map((d) => ({ name: d.name, value: units ? Math.round((d.units / units) * 1000) / 10 : 0 }))
  const valid = orders.filter((o) => o.status !== 'Đã hủy')
  const days = period === '7 ngày qua' ? 7 : period === 'Tháng này' ? 28 : meta?.dates.length ?? 90
  const weekly = meta
    ? Array.from({ length: Math.ceil(meta.dates.length / 7) }, (_, w) => ({
        d: `T${w + 1}`,
        rev: Math.round(sum(meta.daily.sales.slice(w * 7, w * 7 + 7))),
        price: Math.round(sum(meta.daily.demand.slice(w * 7, w * 7 + 7))),
      })).slice(-Math.max(1, Math.ceil(days / 7)))
    : []
  const disc = meta
    ? meta.dates.map((d, i) => ({ d: d.slice(5), price: meta.daily.mean_discount[i] })).slice(-days)
    : []
  const meanDisc = disc.length ? sum(disc.map((x) => x.price)) / disc.length : 1
  const lost = meta ? 1 - sum(meta.daily.sales) / Math.max(sum(meta.daily.demand), 1e-9) : 0
  const sims = (meta?.categories ?? []).slice(0, 3).map((c) => {
    const st = c.certificate.find((w) => w.world === 'stat')!
    const mx = Math.max(st.profit_v5, st.profit_fixed, 1e-9)
    return { label: c.label, a: (st.profit_fixed / mx) * 90, b: (st.profit_v5 / mx) * 90, v: (st.profit_v5 / st.profit_fixed - 1) * 100 }
  })
  const vi = (x: number, d = 1) => x.toFixed(d).replace('.', ',')
  return (
    <>
      <Heading
        title="Báo cáo"
        description="Số liệu bán thật FRN-50K, cầu khôi phục và kết quả mô phỏng của model V5."
        action={
          <div className="report-actions">
            <label className="select-button">
              <select value={period} onChange={(e) => setPeriod(e.target.value)}>
                <option>7 ngày qua</option>
                <option>Tháng này</option>
                <option>Toàn bộ 90 ngày</option>
              </select>
              <ChevronDown size={14} />
            </label>
            <button className="button button-primary" onClick={exportCsv}>
              <Download size={15} /> Xuất Excel
            </button>
            <button className="button button-outline" onClick={() => window.print()}>
              PDF
            </button>
          </div>
        }
      />
      <div className="metrics-grid report-metrics">
        <Metric label="Bán thật (sản phẩm đang bán)" value={Math.round(units).toLocaleString('vi-VN')} change="90 ngày" icon={TrendingUp} tone="sage" note="đơn vị, FRN-50K" />
        <Metric label="Cầu bị mất do hết hàng" value={`${vi(lost * 100)}%`} change="CDL-H" icon={Activity} tone="peach" note="trên tổng cầu khôi phục" down />
        <Metric label="Đơn hàng web" value={String(valid.length)} change={money(sum(valid.map((o) => o.totalAmount)))} icon={ShoppingBag} tone="lilac" note="lưu trong cơ sở dữ liệu" />
        <Metric label="Mức giá thực tế TB" value={`δ = ${vi(meanDisc, 2)}`} change={period} icon={Tag} tone="yellow" note="giá bán / giá niêm yết" />
      </div>
      <div className="reports-chart-grid">
        <section className="panel report-revenue">
          <div className="panel-heading">
            <div>
              <h3>Bán thật & cầu khôi phục theo tuần</h3>
            </div>
            <span>{period}</span>
          </div>
          <div className="chart-legend">
            <span>
              <i className="legend-dot revenue-dot" /> Bán thật
            </span>
            <span>
              <i className="legend-dot price-dot" /> Cầu khôi phục
            </span>
          </div>
          <div className="report-chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weekly}>
                <CartesianGrid stroke="#ebe9e0" strokeDasharray="3 5" vertical={false} />
                <XAxis dataKey="d" />
                <YAxis />
                <Tooltip />
                <Bar dataKey="rev" name="Bán thật" fill="#286747" radius={[4, 4, 0, 0]} />
                <Bar dataKey="price" name="Cầu khôi phục" fill="#d5b77e" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
        <section className="panel category-report">
          <div className="panel-heading">
            <div>
              <h3>Theo nhóm hàng</h3>
            </div>
          </div>
          <div className="donut-wrap">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={data} dataKey="value" nameKey="name" innerRadius="65%" outerRadius="90%" paddingAngle={3} stroke="none">
                  {data.map((d, i) => (
                    <Cell key={d.name} fill={colors[i % colors.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
            <div className="donut-center">
              <b>{Math.round(units).toLocaleString('vi-VN')}</b>
              <small>đơn vị bán</small>
            </div>
          </div>
          <div className="category-legend">
            {data.slice(0, 6).map((d, i) => (
              <div key={d.name}>
                <span>
                  <i style={{ background: colors[i % colors.length] }} />
                  {d.name}
                </span>
                <b>{vi(d.value)}%</b>
              </div>
            ))}
          </div>
        </section>
      </div>
      <div className="reports-lower">
        <section className="panel strategy-panel">
          <div className="panel-heading">
            <div>
              <h3>Giá cố định → V5 (mô phỏng, seed tune)</h3>
            </div>
          </div>
          {sims.map((x) => (
            <div className="compare-row" key={x.label}>
              <span>{x.label}</span>
              <div className="compare-bars">
                <i style={{ width: `${x.a}%` }} />
                <b style={{ width: `${x.b}%` }} />
              </div>
              <strong>{x.v >= 0 ? '+' : ''}{vi(x.v)}%</strong>
            </div>
          ))}
        </section>
        <section className="panel price-report">
          <div className="panel-heading">
            <div>
              <h3>Mức giá thực tế δ theo ngày</h3>
            </div>
          </div>
          <div className="mini-line-chart">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={disc}>
                <CartesianGrid stroke="#ebe9e0" strokeDasharray="3 5" vertical={false} />
                <XAxis dataKey="d" />
                <YAxis hide domain={[0.7, 1]} />
                <Tooltip />
                <Area dataKey="price" name="δ trung bình" stroke="#b08a51" fill="#e9dcc0" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="price-report-foot">
            <span>δ trung bình</span>
            <b>{vi(meanDisc, 3)}</b>
          </div>
        </section>
      </div>
      <div className="report-note">
        <Sparkles size={17} />
        <span>
          <b>Nguồn số liệu</b>
          <small>{meta ? meta.meta.source : 'FreshRetailNet-50K'} · lợi nhuận mô phỏng ở thế giới dừng của từng nhóm.</small>
        </span>
        <span>{products.length} sản phẩm đang theo dõi</span>
      </div>
    </>
  )
}

function SettingsPage({
  settings,
  setSettings,
  save,
}: {
  settings: SettingsData
  setSettings: (s: SettingsData) => void
  save: () => void
}) {
  const update = <K extends keyof SettingsData>(key: K, value: SettingsData[K]) =>
    setSettings({ ...settings, [key]: value })
  const toggle = (
    key: 'dynamicPricing' | 'autoUpdate' | 'emailAlerts' | 'lowStockAlerts',
    label: string,
    desc: string
  ) => (
    <div className="toggle-row">
      <span>
        <b>{label}</b>
        <small>{desc}</small>
      </span>
      <button
        role="switch"
        aria-checked={settings[key]}
        className={`toggle ${settings[key] ? 'on' : ''}`}
        onClick={() => update(key, !settings[key])}
      >
        <i />
      </button>
    </div>
  )
  return (
    <>
      <Heading
        title="Cài đặt"
        description="Quản lý cửa hàng, thông báo và cách hệ thống tự vận hành."
        action={
          <button className="button button-primary" onClick={save}>
            <Check size={16} /> Lưu thay đổi
          </button>
        }
      />
      <div className="settings-layout">
        <div className="settings-main">
          <section className="panel settings-panel">
            <div className="settings-section-heading">
              <span className="settings-icon">
                <House size={18} />
              </span>
              <div>
                <h3>Thông tin cửa hàng</h3>
                <p>Thông tin hiển thị trong không gian quản trị.</p>
              </div>
            </div>
            <div className="settings-fields">
              <label>
                Tên cửa hàng
                <input
                  value={settings.storeName}
                  onChange={(e) => update('storeName', e.target.value)}
                />
              </label>
              <label>
                Email hỗ trợ
                <input
                  type="email"
                  value={settings.email}
                  onChange={(e) => update('email', e.target.value)}
                />
              </label>
              <label>
                Số điện thoại
                <input
                  value={settings.phone}
                  onChange={(e) => update('phone', e.target.value)}
                />
              </label>
              <label>
                Múi giờ
                <select defaultValue="hcm">
                  <option value="hcm">(GMT+07:00) Hồ Chí Minh</option>
                  <option>(GMT+00:00) UTC</option>
                </select>
              </label>
            </div>
          </section>
          <section className="panel settings-panel">
            <div className="settings-section-heading">
              <span className="settings-icon">
                <Gauge size={18} />
              </span>
              <div>
                <h3>Định giá động</h3>
                <p>Kiểm soát tự động hóa và biên độ thay đổi giá.</p>
              </div>
            </div>
            {toggle(
              'dynamicPricing',
              'Kích hoạt hệ thống định giá',
              'Tạo đề xuất giá theo dữ liệu cửa hàng'
            )}
            {toggle(
              'autoUpdate',
              'Tự động cập nhật giá',
              'Áp dụng đề xuất khi đáp ứng quy tắc'
            )}
            <div className="settings-fields">
              <label>
                Giá sàn tối thiểu
                <input
                  type="number"
                  value={settings.minPrice}
                  onChange={(e) => update('minPrice', +e.target.value)}
                />
              </label>
              <label>
                Mức tăng giá tối đa (%)
                <input
                  type="number"
                  value={settings.maxIncrease}
                  onChange={(e) => update('maxIncrease', +e.target.value)}
                />
              </label>
            </div>
          </section>
          <section className="panel settings-panel">
            <div className="settings-section-heading">
              <span className="settings-icon">
                <Bell size={18} />
              </span>
              <div>
                <h3>Thông báo</h3>
                <p>Chọn các cập nhật bạn muốn nhận.</p>
              </div>
            </div>
            {toggle(
              'emailAlerts',
              'Thông báo qua email',
              'Nhận báo cáo định kỳ và thay đổi quan trọng'
            )}
            {toggle(
              'lowStockAlerts',
              'Cảnh báo tồn kho thấp',
              'Thông báo khi sản phẩm còn dưới 10 đơn vị'
            )}
          </section>
        </div>
        <aside className="settings-aside">
          <div className="settings-profile">
            <span className="profile-avatar large-avatar">TA</span>
            <b>Thùy Anh</b>
            <small>Quản trị viên cửa hàng</small>
            <span className="role-badge">
              <ShieldCheck size={13} /> Toàn quyền quản trị
            </span>
          </div>
          <section className="panel access-panel">
            <h3>Thành viên cửa hàng</h3>
            <div className="team-row">
              <span className="mini-avatar">TA</span>
              <span>
                <b>Thùy Anh</b>
                <small>Quản trị viên</small>
              </span>
              <span>Chủ cửa hàng</span>
            </div>
            <button
              className="button button-outline full-width"
              onClick={() =>
                alert('Tính năng mời thành viên khả dụng khi kết nối tài khoản cửa hàng.')
              }
            >
              + Mời thành viên
            </button>
          </section>
          <div className="settings-tip">
            <Leaf size={17} />
            <span>
              <b>Mẹo nhỏ</b>
              <small>Cấu hình được tự lưu trên thiết bị này.</small>
            </span>
          </div>
        </aside>
      </div>
      <div className="settings-mobile-save">
        <button className="button button-primary" onClick={save}>
          <Check size={16} /> Lưu thay đổi
        </button>
      </div>
    </>
  )
}

function Help({
  faq,
  setFaq,
  toast,
}: {
  faq: number
  setFaq: (n: number) => void
  toast: (s: string) => void
}) {
  const topics = [
    [
      'Làm quen với định giá động',
      'ShopMart phân tích giá cơ sở, mùa vụ, nhu cầu và tồn kho để đề xuất giá. Bạn có thể xem lý do trong tab Quản lý giá.',
    ],
    [
      'Thiết lập quy tắc giá',
      'Mở Định giá động → Quy tắc giá. Điều chỉnh hệ số và xem giá mẫu thay đổi ngay trước khi áp dụng.',
    ],
    [
      'Quản lý sản phẩm',
      'Mở Sản phẩm để tìm kiếm, lọc danh mục, xem tồn kho và giá. Dùng Thêm sản phẩm để tạo sản phẩm mới.',
    ],
    [
      'Xuất báo cáo cửa hàng',
      'Trong Báo cáo, chọn khoảng thời gian rồi xuất dữ liệu CSV tương thích Excel hoặc mở hộp thoại in để lưu PDF.',
    ],
  ]
  return (
    <>
      <Heading
        title="Trợ giúp"
        description="Tìm câu trả lời nhanh hoặc kết nối với đội ngũ ShopMart."
        action={
          <button
            className="button button-outline"
            onClick={() => toast('Đã gửi yêu cầu hỗ trợ')}
          >
            <CircleHelp size={16} /> Liên hệ hỗ trợ
          </button>
        }
      />
      <div className="help-layout">
        <section className="panel help-topics">
          <h3>Bắt đầu từ điều bạn cần</h3>
          {topics.map(([q, a], i) => (
            <div className={`faq-item ${faq === i ? 'open' : ''}`} key={q}>
              <button onClick={() => setFaq(faq === i ? -1 : i)}>
                <span>0{i + 1}</span>
                <b>{q}</b>
                {faq === i ? <X size={15} /> : <Plus size={15} />}
              </button>
              {faq === i && <p>{a}</p>}
            </div>
          ))}
        </section>
        <aside className="help-aside">
          <div className="support-visual">
            <span className="support-head" />
            <span className="support-body" />
            <span className="support-headset" />
          </div>
          <section className="panel contact-panel">
            <h3>Chúng tôi luôn ở đây.</h3>
            <p>Đội ngũ hỗ trợ sẵn sàng giúp bạn.</p>
            <div className="contact-detail">
              <span>Hotline</span>
              <b>1800 1234</b>
            </div>
            <div className="contact-detail">
              <span>Email</span>
              <b>support@shopmart.vn</b>
            </div>
            <button
              className="button button-primary full-width"
              onClick={() => toast('Đã mở yêu cầu hỗ trợ mới')}
            >
              Gửi yêu cầu <ArrowRight size={15} />
            </button>
            <small className="support-hours">Thứ 2 – Thứ 6 · 08:00 – 18:00</small>
          </section>
        </aside>
      </div>
    </>
  )
}

function ProductModal({
  mode,
  product,
  close,
  edit,
  save,
}: {
  mode: 'add' | 'edit' | 'detail'
  product: Product | null
  close: () => void
  edit: () => void
  save: (p: Product) => void
}) {
  const [name, setName] = useState(product?.name ?? '')
  const [id, setId] = useState(product?.id ?? '')
  const [cat, setCat] = useState<Category>(product?.category ?? 'Nội thất')
  const [base, setBase] = useState(product?.base ?? 1000000)
  const [current, setCurrent] = useState(product?.current ?? 1000000)
  const [stock, setStock] = useState(product?.stock ?? 10)
  const [imageUrl, setImageUrl] = useState(
    product?.image ??
      'https://images.unsplash.com/photo-1494438639946-1ebd1d20bf85?auto=format&fit=crop&w=720&q=82'
  )
  const [status, setStatus] = useState<Product['status']>(product?.status ?? 'Đang bán')
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    save({
      id: id.trim() || `SM-${Date.now().toString().slice(-6)}`,
      name,
      category: cat,
      image: imageUrl,
      base,
      current,
      stock,
      status,
      description: product?.description,
      rating: product?.rating ?? 4.8,
      reviewCount: product?.reviewCount ?? 15,
    })
  }
  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <section className="product-modal" role="dialog" aria-modal="true">
        <div className="modal-heading">
          <div>
            <h2>
              {mode === 'detail'
                ? product?.name
                : mode === 'edit'
                ? 'Chỉnh sửa sản phẩm'
                : 'Sản phẩm mới'}
            </h2>
          </div>
          <button className="icon-button" onClick={close}>
            <X size={18} />
          </button>
        </div>
        {mode === 'detail' && product ? (
          <>
            <img className="detail-photo" src={product.image} alt={product.name} />
            <div className="detail-meta">
              <span>{product.category}</span>
              <span>{product.id}</span>
              <span>{product.stock} sản phẩm trong kho</span>
            </div>
            <div className="detail-prices">
              <div>
                <small>Giá cơ sở</small>
                <b>{money(product.base)}</b>
              </div>
              <div>
                <small>Giá hiện tại</small>
                <b>{money(product.current)}</b>
              </div>
            </div>
            <button
              className="button button-primary full-width"
              onClick={edit}
            >
              <Pencil size={15} /> Chỉnh sửa sản phẩm
            </button>
          </>
        ) : (
          <form onSubmit={submit}>
            <div className="form-grid">
              <label>
                Tên sản phẩm
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              <label>
                Mã sản phẩm
                <input value={id} onChange={(e) => setId(e.target.value)} />
              </label>
              <label>
                Danh mục
                <select
                  value={cat}
                  onChange={(e) => setCat(e.target.value as Category)}
                >
                  {categories.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label>
                Trạng thái
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as Product['status'])}
                >
                  <option>Đang bán</option>
                  <option>Tạm ẩn</option>
                </select>
              </label>
              <label>
                Giá cơ sở (₫)
                <input
                  type="number"
                  min="0"
                  value={base}
                  onChange={(e) => setBase(+e.target.value)}
                />
              </label>
              <label>
                Giá hiện tại (₫)
                <input
                  type="number"
                  min="0"
                  value={current}
                  onChange={(e) => setCurrent(+e.target.value)}
                />
              </label>
              <label>
                Số lượng tồn kho
                <input
                  type="number"
                  min="0"
                  value={stock}
                  onChange={(e) => setStock(+e.target.value)}
                />
              </label>
              <label className="form-wide">
                URL hình ảnh
                <input
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                />
              </label>
            </div>
            <div className="modal-actions">
              <button
                type="button"
                className="button button-outline"
                onClick={close}
              >
                Hủy
              </button>
              <button className="button button-primary">
                <Check size={15} />
                {mode === 'edit' ? 'Lưu thay đổi' : 'Thêm sản phẩm'}
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  )
}

export default App
