import React, { useEffect, useMemo, useState } from 'react'
import { PackageSearch, SlidersHorizontal } from 'lucide-react'
import type { Product } from '../../types'
import { ProductCard } from './ProductCard'
import { categoriesOf } from '../../data/mockData'

interface StoreCatalogProps {
  products: Product[]
  searchQuery: string
  setSearchQuery: (q: string) => void
  onQuickView: (product: Product) => void
  onAddToCart: (product: Product) => void
  wishlistIds: string[]
  onToggleWishlist: (product: Product) => void
  initialCategory?: string
  title?: string
  subtitle?: string
  defaultSort?: Sort
}

type Sort = 'featured' | 'best' | 'price-asc' | 'price-desc' | 'sale'
const PRICES = [
  { id: 'all', label: 'Mọi mức giá', min: 0, max: Infinity },
  { id: 'lt30', label: 'Dưới 30.000₫', min: 0, max: 30000 },
  { id: '30-80', label: '30.000 – 80.000₫', min: 30000, max: 80000 },
  { id: 'gt80', label: 'Trên 80.000₫', min: 80000, max: Infinity },
]
const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').toLowerCase()

export const StoreCatalog: React.FC<StoreCatalogProps> = ({
  products,
  searchQuery,
  setSearchQuery,
  onQuickView,
  onAddToCart,
  wishlistIds,
  onToggleWishlist,
  initialCategory = 'Tất cả',
  title = 'Tất cả sản phẩm',
  subtitle,
  defaultSort = 'featured',
}) => {
  const [cat, setCat] = useState(initialCategory)
  const [price, setPrice] = useState('all')
  const [inStock, setInStock] = useState(false)
  const [sort, setSort] = useState<Sort>(defaultSort)
  useEffect(() => setCat(initialCategory), [initialCategory])

  const live = products.filter((p) => p.status !== 'Tạm ẩn')
  const cats = ['Tất cả', ...categoriesOf(live)]
  const range = PRICES.find((p) => p.id === price)!
  const list = useMemo(() => {
    const q = fold(searchQuery.trim())
    return live
      .filter((p) => (cat === 'Tất cả' || p.category === cat) && p.current >= range.min && p.current < range.max)
      .filter((p) => !inStock || p.stock > 0)
      .filter((p) => !q || fold(`${p.name} ${p.category}`).includes(q))
      .sort((a, b) => {
        if (sort === 'price-asc') return a.current - b.current
        if (sort === 'price-desc') return b.current - a.current
        if (sort === 'best') return (b.sold ?? 0) - (a.sold ?? 0)
        if (sort === 'sale') return a.current / a.base - b.current / b.base
        return 0
      })
  }, [live, cat, range, inStock, sort, searchQuery])

  const reset = () => {
    setCat('Tất cả')
    setPrice('all')
    setInStock(false)
    setSearchQuery('')
  }

  return (
    <div className="sm-catalog">
      <div className="sm-catalog-head">
        <div>
          <h1>{title}</h1>
          <p>
            {subtitle ?? (searchQuery ? `Kết quả cho “${searchQuery}”` : 'Hàng tươi nhập mỗi sáng, giao trong 2 giờ')}
            <i className="sm-sep" />
            {list.length} sản phẩm
          </p>
        </div>
        <label className="sm-sort">
          <SlidersHorizontal size={16} />
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sắp xếp">
            <option value="featured">Nổi bật</option>
            <option value="best">Bán chạy</option>
            <option value="sale">Giảm giá nhiều</option>
            <option value="price-asc">Giá thấp → cao</option>
            <option value="price-desc">Giá cao → thấp</option>
          </select>
        </label>
      </div>

      <div className="sm-chips">
        {cats.map((c) => (
          <button key={c} className={cat === c ? 'active' : ''} onClick={() => setCat(c)}>
            {c}
          </button>
        ))}
      </div>

      <div className="sm-catalog-body">
        <aside className="sm-filters">
          <h3>Mức giá</h3>
          {PRICES.map((p) => (
            <label key={p.id} className="sm-radio">
              <input type="radio" name="price" checked={price === p.id} onChange={() => setPrice(p.id)} />
              {p.label}
            </label>
          ))}
          <h3>Tình trạng</h3>
          <label className="sm-radio">
            <input type="checkbox" checked={inStock} onChange={(e) => setInStock(e.target.checked)} />
            Chỉ hiện hàng còn
          </label>
          <button className="sm-link" onClick={reset}>
            Xóa bộ lọc
          </button>
        </aside>

        <div>
          {list.length ? (
            <div className="sm-grid sm-grid-4">
              {list.map((p) => (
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
          ) : (
            <div className="sm-empty">
              <PackageSearch size={40} />
              <b>Không tìm thấy sản phẩm phù hợp</b>
              <button className="sm-btn sm-btn-primary" onClick={reset}>
                Xóa bộ lọc
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
