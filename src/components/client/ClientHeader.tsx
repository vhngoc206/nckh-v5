import React, { useState } from 'react'
import { Heart, LogOut, Package, Search, ShoppingCart, Truck, User, LayoutDashboard, Leaf } from 'lucide-react'
import type { ClientPage, UserProfile } from '../../types'

interface ClientHeaderProps {
  currentPage: ClientPage
  setCurrentPage: (page: ClientPage) => void
  cartCount: number
  wishlistCount: number
  openCart: () => void
  openWishlist: () => void
  openAuth: () => void
  openOrders: () => void
  user: UserProfile | null
  logout: () => void
  onSwitchToAdmin: () => void
  searchQuery: string
  setSearchQuery: (query: string) => void
}

const NAV: { id: ClientPage; label: string }[] = [
  { id: 'home', label: 'Trang chủ' },
  { id: 'catalog', label: 'Tất cả sản phẩm' },
  { id: 'recommended', label: 'Ưu đãi hôm nay' },
  { id: 'bestsellers', label: 'Bán chạy' },
]

export const ClientHeader: React.FC<ClientHeaderProps> = ({
  currentPage,
  setCurrentPage,
  cartCount,
  wishlistCount,
  openCart,
  openWishlist,
  openAuth,
  openOrders,
  user,
  logout,
  onSwitchToAdmin,
  searchQuery,
  setSearchQuery,
}) => {
  const [menuOpen, setMenuOpen] = useState(false)

  const search = (q: string) => {
    setSearchQuery(q)
    if (currentPage !== 'catalog') setCurrentPage('catalog')
  }

  return (
    <header className="sm-header">
      <div className="sm-topbar">
        <div className="sm-container sm-topbar-inner">
          <span>
            <Truck size={14} /> Miễn phí giao hàng cho đơn từ 300.000₫
          </span>
          <span className="sm-topbar-right">Website demo nghiên cứu, không bán hàng thật</span>
        </div>
      </div>

      <div className="sm-container sm-header-main">
        <button className="sm-logo" onClick={() => setCurrentPage('home')} aria-label="Về trang chủ">
          <span className="sm-logo-mark">
            <Leaf size={20} />
          </span>
          <span className="sm-logo-text">
            ShopMart<small>Tươi ngon mỗi ngày</small>
          </span>
        </button>

        <label className="sm-search">
          <Search size={18} />
          <input
            value={searchQuery}
            onChange={(e) => search(e.target.value)}
            placeholder="Tìm rau, trái cây, thịt cá…"
            aria-label="Tìm sản phẩm"
          />
        </label>

        <div className="sm-actions">
          {user?.role === 'admin' && (
            <button className="sm-admin-btn" onClick={onSwitchToAdmin}>
              <LayoutDashboard size={18} /> Quản trị
            </button>
          )}
          {user ? (
            <div className="sm-account">
              <button className="sm-icon-btn sm-account-btn" onClick={() => setMenuOpen((v) => !v)}>
                <User size={20} />
                <span className="sm-account-label">
                  <small>Xin chào</small>
                  {user.name.split(' ').pop()}
                </span>
              </button>
              {menuOpen && (
                <div className="sm-account-menu" onMouseLeave={() => setMenuOpen(false)}>
                  <button
                    onClick={() => {
                      setMenuOpen(false)
                      openOrders()
                    }}
                  >
                    <Package size={16} /> Đơn hàng của tôi
                  </button>
                  {user.role === 'admin' && (
                    <button
                      onClick={() => {
                        setMenuOpen(false)
                        onSwitchToAdmin()
                      }}
                    >
                      <LayoutDashboard size={16} /> Trang quản trị
                    </button>
                  )}
                  <button
                    onClick={() => {
                      setMenuOpen(false)
                      logout()
                    }}
                  >
                    <LogOut size={16} /> Đăng xuất
                  </button>
                </div>
              )}
            </div>
          ) : (
            <button className="sm-icon-btn sm-account-btn" onClick={openAuth}>
              <User size={20} />
              <span className="sm-account-label">
                <small>Tài khoản</small>Đăng nhập
              </span>
            </button>
          )}
          <button className="sm-icon-btn" onClick={openWishlist} aria-label="Yêu thích">
            <Heart size={20} />
            {wishlistCount > 0 && <i className="sm-count">{wishlistCount}</i>}
          </button>
          <button className="sm-cart-btn" onClick={openCart} aria-label="Giỏ hàng">
            <ShoppingCart size={20} />
            <span className="sm-cart-label">Giỏ hàng</span>
            {cartCount > 0 && <i className="sm-count">{cartCount}</i>}
          </button>
        </div>
      </div>

      <nav className="sm-nav">
        <div className="sm-container sm-nav-inner">
          {NAV.map((n) => (
            <button
              key={n.id}
              className={currentPage === n.id ? 'active' : ''}
              onClick={() => {
                if (n.id === 'catalog') setSearchQuery('')
                setCurrentPage(n.id)
              }}
            >
              {n.label}
            </button>
          ))}
        </div>
      </nav>
    </header>
  )
}
