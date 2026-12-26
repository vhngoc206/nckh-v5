import React from 'react'
import {
  ArrowRight,
  Sparkles,
  ShieldCheck,
  Truck,
  RotateCcw,
  Headphones,
  Flame,
  CheckCircle2,
} from 'lucide-react'
import type { Product, ClientPage } from '../../types'
import { ProductCard } from './ProductCard'
import { categoriesOf, money } from '../../data/mockData'

interface StoreHomeProps {
  products: Product[]
  selectedCategory: string
  setSelectedCategory: (cat: string) => void
  onQuickView: (product: Product) => void
  onAddToCart: (product: Product) => void
  wishlistIds: string[]
  onToggleWishlist: (product: Product) => void
  setCurrentPage: (page: ClientPage) => void
}

export const StoreHome: React.FC<StoreHomeProps> = ({
  products,
  selectedCategory,
  setSelectedCategory,
  onQuickView,
  onAddToCart,
  wishlistIds,
  onToggleWishlist,
  setCurrentPage,
}) => {
  // AI Recommended products
  const discounted = [...products]
    .filter((p) => p.v5 && p.v5.certified && p.v5.delta < 1)
    .sort((a, b) => a.v5!.delta - b.v5!.delta || (b.sales90 ?? 0) - (a.sales90 ?? 0))
  const aiRecommended = (discounted.length ? discounted : products).slice(0, 3)

  // Bestsellers
  const bestsellers = [...products]
    .filter((p) => p.stock > 0)
    .sort((a, b) => (b.sales90 ?? 0) - (a.sales90 ?? 0))
    .slice(0, 4)

  // Filtered products for main catalog grid
  const filteredProducts =
    selectedCategory === 'Tất cả'
      ? products
      : products.filter((p) => p.category === selectedCategory)

  return (
    <div>
      {/* Hero Section */}
      <section className="client-hero">
        <div className="client-hero-content">
          <span className="hero-tag">
            <Sparkles size={14} /> HÀNG TƯƠI · ĐỊNH GIÁ BẰNG MODEL V5
          </span>
          <h1 className="client-hero-title">
            Hàng tươi mỗi ngày, <em>giá vừa</em> đúng lúc.
          </h1>
          <p className="client-hero-desc">
            Sản phẩm là các chuỗi bán thật trong bộ dữ liệu FreshRetailNet-50K. Giá và lượng
            nhập mỗi ngày do model V5 của nhóm NCKH khuyến nghị: khôi phục cầu bị che khi hết
            hàng, ước lượng độ co giãn và chỉ giảm giá khi đã được chứng nhận an toàn.
          </p>
          <div className="hero-actions">
            <button
              className="button button-primary"
              style={{ padding: '0 24px', height: '44px', fontSize: '14px' }}
              onClick={() => setCurrentPage('catalog')}
            >
              Khám phá cửa hàng <ArrowRight size={16} />
            </button>
            <button
              className="button button-outline"
              style={{ padding: '0 20px', height: '44px', fontSize: '14px' }}
              onClick={() => setCurrentPage('recommended')}
            >
              <Sparkles size={15} color="#c58b45" /> Gợi ý AI hôm nay
            </button>
          </div>
        </div>
        <div className="client-hero-bg">
          <div className="hero-nckh-badge">
            <Sparkles size={22} color="#174b35" />
            <div>
              <b>Model V5 · FRN-50K</b>
              <small>Giá + lượng đặt hàng hàng tươi</small>
            </div>
          </div>
        </div>
      </section>

      {/* Trust Badges */}
      <section className="client-features-bar">
        <div className="feature-box">
          <div className="feature-icon-wrap">
            <Truck size={22} />
          </div>
          <div className="feature-info">
            <b>Giao hàng toàn quốc</b>
            <small>Miễn phí đơn từ 1.000.000₫</small>
          </div>
        </div>
        <div className="feature-box">
          <div className="feature-icon-wrap">
            <ShieldCheck size={22} />
          </div>
          <div className="feature-info">
            <b>Dữ liệu thật</b>
            <small>Dữ liệu bán thật, không dựng mẫu</small>
          </div>
        </div>
        <div className="feature-box">
          <div className="feature-icon-wrap">
            <RotateCcw size={22} />
          </div>
          <div className="feature-info">
            <b>Tươi trong ngày</b>
            <small>Đặt hàng theo PN-KM, hạn chế tồn dư</small>
          </div>
        </div>
        <div className="feature-box">
          <div className="feature-icon-wrap">
            <Headphones size={22} />
          </div>
          <div className="feature-info">
            <b>Hỗ trợ 24/7</b>
            <small>Đội ngũ chuyên viên tư vấn tận tâm</small>
          </div>
        </div>
      </section>

      {/* AI Recommendation Engine Block */}
      <section className="ai-recommend-container">
        <span className="ai-badge-header">
          <Sparkles size={14} /> MODEL V5 · ĐỀ XUẤT GIÁ
        </span>
        <h2 className="ai-header-title">Đang có giá tốt theo model V5</h2>
        <p className="ai-header-sub">
          Những sản phẩm mà model V5 đang khuyến nghị giảm giá: nhóm hàng có độ co giãn
          đủ lớn và đã qua chứng nhận an toàn trên mô phỏng.
        </p>

        <div className="ai-cards-grid">
          {aiRecommended.map((p, idx) => (
            <div
              key={p.id}
              className="ai-card-item"
              onClick={() => onQuickView(p)}
            >
              <img src={p.image} alt={p.name} />
              <div className="ai-card-info">
                <span className="ai-card-reason">
                  <CheckCircle2 size={12} style={{ display: 'inline', marginRight: '4px' }} />
                  {p.v5
                    ? p.v5.delta < 1
                      ? `V5 đề xuất giảm còn ${Math.round(p.v5.delta * 100)}% giá · γ = ${p.v5.gamma.toFixed(2)}`
                      : `V5 giữ giá niêm yết · γ = ${p.v5.gamma.toFixed(2)}`
                    : `Gợi ý #${idx + 1}`}
                </span>
                <b>{p.name}</b>
                <div className="ai-card-price-row">
                  <span className="ai-card-price">{money(p.current)}</span>
                  <span
                    style={{
                      fontSize: '11px',
                      color: '#286747',
                      background: '#e4f1e1',
                      padding: '2px 6px',
                      borderRadius: '4px',
                      fontWeight: 600,
                    }}
                  >
                    Xem chi tiết →
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Bestsellers Section */}
      <section style={{ marginBottom: '44px' }}>
        <div className="client-section-heading">
          <div>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                fontSize: '11px',
                fontWeight: 700,
                color: '#bd5338',
                letterSpacing: '1px',
              }}
            >
              <Flame size={14} /> XU HƯỚNG MUA SẮM
            </span>
            <h2>Bán chạy nhất (97 ngày dữ liệu thật)</h2>
            <p>Xếp theo lượng bán thật trong FreshRetailNet-50K.</p>
          </div>
          <button
            className="link-button"
            onClick={() => setCurrentPage('bestsellers')}
          >
            Xem tất cả bán chạy <ArrowRight size={14} />
          </button>
        </div>

        <div className="client-product-grid">
          {bestsellers.map((p) => (
            <ProductCard
              key={p.id}
              product={p}
              onQuickView={onQuickView}
              onAddToCart={onAddToCart}
              isWishlisted={wishlistIds.includes(p.id)}
              onToggleWishlist={onToggleWishlist}
            />
          ))}
        </div>
      </section>

      {/* Main Catalog with Category Filter */}
      <section>
        <div className="client-section-heading">
          <div>
            <h2>Tất cả sản phẩm</h2>
            <p>Mỗi sản phẩm là một chuỗi cửa hàng × mã hàng thật, nhóm theo danh mục đã ẩn danh.</p>
          </div>
          <button
            className="link-button"
            onClick={() => setCurrentPage('catalog')}
          >
            Mở bộ lọc nâng cao <ArrowRight size={14} />
          </button>
        </div>

        {/* Category Pills */}
        <div className="category-pills-bar">
          <button
            className={`category-pill-btn ${selectedCategory === 'Tất cả' ? 'active' : ''}`}
            onClick={() => setSelectedCategory('Tất cả')}
          >
            Tất cả ({products.length})
          </button>
          {categoriesOf(products).map((cat) => (
            <button
              key={cat}
              className={`category-pill-btn ${selectedCategory === cat ? 'active' : ''}`}
              onClick={() => setSelectedCategory(cat)}
            >
              {cat} ({products.filter((p) => p.category === cat).length})
            </button>
          ))}
        </div>

        {/* Products Grid */}
        <div className="client-product-grid">
          {filteredProducts.map((p) => (
            <ProductCard
              key={p.id}
              product={p}
              onQuickView={onQuickView}
              onAddToCart={onAddToCart}
              isWishlisted={wishlistIds.includes(p.id)}
              onToggleWishlist={onToggleWishlist}
            />
          ))}
        </div>
      </section>
    </div>
  )
}
