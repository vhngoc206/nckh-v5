import React from 'react'
import { Heart, Plus } from 'lucide-react'
import type { Product } from '../../types'
import { money } from '../../data/mockData'

interface ProductCardProps {
  product: Product
  onQuickView: (product: Product) => void
  onAddToCart: (product: Product) => void
  isWishlisted: boolean
  onToggleWishlist: (product: Product) => void
}

const sold = (n?: number) => (n ? (n >= 1000 ? `${(n / 1000).toFixed(1).replace('.', ',')}k` : `${n}`) : '0')

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  onQuickView,
  onAddToCart,
  isWishlisted,
  onToggleWishlist,
}) => {
  const out = product.stock <= 0
  const badgeClass = product.badge?.startsWith('-') ? 'sale' : product.badge === 'Bán chạy' ? 'hot' : 'low'
  return (
    <article className={`sm-card ${out ? 'is-out' : ''}`}>
      <button className="sm-card-media" onClick={() => onQuickView(product)} aria-label={`Xem ${product.name}`}>
        <img src={product.image} alt={product.name} loading="lazy" />
        {product.badge && <span className={`sm-badge ${badgeClass}`}>{product.badge}</span>}
        {out && <span className="sm-out">Tạm hết hàng</span>}
      </button>
      <button
        className={`sm-heart ${isWishlisted ? 'active' : ''}`}
        onClick={() => onToggleWishlist(product)}
        aria-label="Yêu thích"
      >
        <Heart size={16} fill={isWishlisted ? 'currentColor' : 'none'} />
      </button>
      <div className="sm-card-body">
        <button className="sm-card-name" onClick={() => onQuickView(product)}>
          {product.name}
        </button>
        <div className="sm-card-unit">
          <span>{product.unit}</span>
          <span>Đã bán {sold(product.sold)}</span>
        </div>
        <div className="sm-card-foot">
          <div className="sm-price">
            <b>{money(product.current)}</b>
            {product.base > product.current && <s>{money(product.base)}</s>}
          </div>
          <button className="sm-add" onClick={() => onAddToCart(product)} disabled={out} aria-label="Thêm vào giỏ">
            <Plus size={18} strokeWidth={2.6} />
          </button>
        </div>
      </div>
    </article>
  )
}
