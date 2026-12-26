import React, { useMemo, useState } from 'react'
import { ArrowRight, BadgePercent, Clock3, Copy, RefreshCcw, ShieldCheck, Truck, Wallet } from 'lucide-react'
import type { ClientPage, Product } from '../../types'
import { ProductCard } from './ProductCard'
import { categoriesOf } from '../../data/mockData'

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

const CODES = [
  { code: 'CHAOBAN', text: 'Giảm 15% đơn đầu tiên', note: 'Tối đa 40.000₫' },
  { code: 'TUOINGON', text: 'Giảm 10% mọi đơn', note: 'Tối đa 50.000₫' },
  { code: 'FREESHIP', text: 'Miễn phí giao hàng', note: 'Áp dụng toàn bộ đơn' },
]

export const StoreHome: React.FC<StoreHomeProps> = ({
  products,
  setSelectedCategory,
  onQuickView,
  onAddToCart,
  wishlistIds,
  onToggleWishlist,
  setCurrentPage,
}) => {
  const [copied, setCopied] = useState('')
  const live = products.filter((p) => p.status !== 'Tạm ẩn')
  const cats = useMemo(
    () =>
      categoriesOf(live).map((name) => {
        const items = live.filter((p) => p.category === name)
        return { name, count: items.length, image: items[0]?.image, icon: items[0]?.icon }
      }),
    [live]
  )
  const deals = [...live].filter((p) => p.current < p.base).sort((a, b) => a.current / a.base - b.current / b.base)
  const best = [...live].sort((a, b) => (b.sold ?? 0) - (a.sold ?? 0))
  const pick = (name: string) => live.find((p) => p.name === name)?.image
  const hero = [pick('Dâu tây') ?? best[0]?.image, pick('Bông cải xanh') ?? best[1]?.image, pick('Cá hồi phi lê') ?? best[2]?.image]

  const openCategory = (name: string) => {
    setSelectedCategory(name)
    setCurrentPage('catalog')
  }
  const copy = (code: string) => {
    navigator.clipboard?.writeText(code).catch(() => undefined)
    setCopied(code)
    setTimeout(() => setCopied(''), 1600)
  }
  const grid = (list: Product[]) => (
    <div className="sm-grid">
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
  )

  return (
    <div className="sm-home">
      <section className="sm-hero">
        <div className="sm-hero-copy">
          <span className="sm-eyebrow">Đi chợ online · giao tận nhà</span>
          <h1>
            Rau củ, thịt cá
            <br />
            <em>tươi mới mỗi sáng</em>
          </h1>
          <p>Hàng nhập về trong ngày, đóng gói sạch sẽ và giao đến bạn trong 2 giờ. Không tươi, hoàn tiền.</p>
          <div className="sm-hero-cta">
            <button className="sm-btn sm-btn-primary" onClick={() => setCurrentPage('catalog')}>
              Mua sắm ngay <ArrowRight size={18} />
            </button>
            <button className="sm-btn sm-btn-ghost" onClick={() => setCurrentPage('recommended')}>
              <BadgePercent size={18} /> Xem ưu đãi
            </button>
          </div>
          <ul className="sm-hero-points">
            <li>
              <Clock3 size={16} /> Giao trong 2 giờ
            </li>
            <li>
              <RefreshCcw size={16} /> Đổi trả 24 giờ
            </li>
          </ul>
        </div>
        <div className="sm-hero-art" aria-hidden>
          <div className="sm-blob sm-blob-a">{hero[0] && <img src={hero[0]} alt="" />}</div>
          <div className="sm-blob sm-blob-b">{hero[1] && <img src={hero[1]} alt="" />}</div>
          <div className="sm-blob sm-blob-c">{hero[2] && <img src={hero[2]} alt="" />}</div>
          <div className="sm-hero-sticker">
            <b>-15%</b>
            <span>đơn đầu tiên</span>
          </div>
        </div>
      </section>

      <section className="sm-section">
        <div className="sm-section-head">
          <h2>Danh mục</h2>
          <button onClick={() => setCurrentPage('catalog')}>
            Xem tất cả <ArrowRight size={16} />
          </button>
        </div>
        <div className="sm-cats">
          {cats.map((c) => (
            <button key={c.name} className="sm-cat" onClick={() => openCategory(c.name)}>
              <span className="sm-cat-img">{c.image && <img src={c.image} alt="" loading="lazy" />}</span>
              <b>{c.name}</b>
              <small>{c.count} sản phẩm</small>
            </button>
          ))}
        </div>
      </section>

      {deals.length > 0 && (
        <section className="sm-section sm-deals">
          <div className="sm-section-head">
            <h2>
              <BadgePercent size={24} /> Ưu đãi hôm nay
            </h2>
            <button onClick={() => setCurrentPage('recommended')}>
              Xem tất cả <ArrowRight size={16} />
            </button>
          </div>
          {grid(deals.slice(0, 5))}
        </section>
      )}

      <section className="sm-codes">
        {CODES.map((c) => (
          <button key={c.code} className="sm-code" onClick={() => copy(c.code)}>
            <span className="sm-code-left">
              <b>{c.text}</b>
              <small>{c.note}</small>
            </span>
            <span className="sm-code-right">
              <code>{c.code}</code>
              <small>
                <Copy size={12} /> {copied === c.code ? 'Đã sao chép' : 'Sao chép'}
              </small>
            </span>
          </button>
        ))}
      </section>

      <section className="sm-section">
        <div className="sm-section-head">
          <h2>Bán chạy nhất</h2>
          <button onClick={() => setCurrentPage('bestsellers')}>
            Xem tất cả <ArrowRight size={16} />
          </button>
        </div>
        {grid(best.slice(0, 10))}
      </section>

      {cats.slice(0, 2).map((c) => (
        <section className="sm-section" key={c.name}>
          <div className="sm-section-head">
            <h2>{c.name}</h2>
            <button onClick={() => openCategory(c.name)}>
              Xem thêm <ArrowRight size={16} />
            </button>
          </div>
          {grid(live.filter((p) => p.category === c.name).slice(0, 5))}
        </section>
      ))}

      <section className="sm-trust">
        <div>
          <Truck size={24} />
          <b>Giao nhanh 2 giờ</b>
          <small>Nội thành, từ 7h đến 21h</small>
        </div>
        <div>
          <ShieldCheck size={24} />
          <b>Tươi hoặc hoàn tiền</b>
          <small>Đổi trả trong 24 giờ</small>
        </div>
        <div>
          <Wallet size={24} />
          <b>Thanh toán linh hoạt</b>
          <small>COD, MoMo, VietQR</small>
        </div>
        <div>
          <RefreshCcw size={24} />
          <b>Nhập hàng mỗi sáng</b>
          <small>Đủ hàng, ít tồn kho</small>
        </div>
      </section>
    </div>
  )
}
