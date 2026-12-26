import React, { useEffect, useMemo, useState } from 'react'
import { ArrowRight, ArrowUpRight, Check, ChefHat, Copy, Plus, RefreshCcw, ShieldCheck, Truck, Wallet } from 'lucide-react'
import type { ClientPage, Product } from '../../types'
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

// Ảnh chụp thật từ Unsplash (giấy phép miễn phí)
const photo = (id: string, w: number, h: number) =>
  `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&h=${h}&q=78`

const SLIDES = [
  {
    img: '1488459716781-31db52582fe9',
    title: ['Cả khu chợ tươi', 'về tận bếp nhà bạn'],
    text: 'Rau củ, trái cây, thịt cá chọn kỹ từ sáng sớm và giao trong 2 giờ',
    cta: 'Đi chợ ngay',
    cat: 'Tất cả',
    pick: 'Cà chua',
  },
  {
    img: '1619566636858-adf3ef46400b',
    title: ['Trái cây chín tới', 'ngọt từ miếng đầu'],
    text: 'Xoài, nho, dâu, cam được lựa từng trái, không ngon đổi ngay trong ngày',
    cta: 'Chọn trái cây',
    cat: 'Trái cây',
    pick: 'Dâu tây',
  },
  {
    img: '1615141982883-c7ad0e69fd62',
    title: ['Hải sản ướp đá', 'tươi như vừa lên bờ'],
    text: 'Cá, tôm, hàu giữ lạnh suốt đường đi, làm sạch sẵn để nấu liền',
    cta: 'Xem hải sản',
    cat: 'Hải sản',
    pick: 'Cá hồi phi lê',
  },
]

const CATS: Record<string, { img: string; line: string }> = {
  'Rau lá': { img: '1574316071802-0d684efa7bf5', line: 'Non xanh, giòn lá' },
  'Trái cây': { img: '1519996529931-28324d5a630e', line: 'Chín cây, ngọt tự nhiên' },
  'Củ quả': { img: '1598170845058-32b9d6a5da37', line: 'Chắc củ, để được lâu' },
  'Thịt tươi': { img: '1690983321750-ad6f6d59a84b', line: 'Thịt mới trong ngày' },
  'Hải sản': { img: '1611214774777-3d997a9d0e35', line: 'Ướp đá từ bến cảng' },
  'Nấm & gia vị': { img: '1583328439472-8130d925d63c', line: 'Thêm vị cho món ngon' },
}

const MEALS = [
  {
    name: 'Salad bơ sốt chanh',
    time: '15 phút',
    img: '1547496502-affa22d38842',
    items: ['Xà lách lô lô', 'Bơ sáp', 'Cà chua', 'Chanh vàng'],
  },
  {
    name: 'Bò áp chảo khoai tây',
    time: '30 phút',
    img: '1690983329845-638ec321647d',
    items: ['Thăn bò', 'Khoai tây', 'Tỏi ta', 'Cần tây'],
  },
  {
    name: 'Bữa sáng trái cây',
    time: '5 phút',
    img: '1628689469838-524a4a973b8e',
    items: ['Dâu tây', 'Việt quất', 'Cam sành', 'Chuối già'],
  },
]

const CODES = [
  { code: 'CHAOBAN', big: '15%', text: 'Đơn hàng đầu tiên', note: 'Giảm tối đa 40.000₫' },
  { code: 'TUOINGON', big: '10%', text: 'Mọi đơn hàng', note: 'Giảm tối đa 50.000₫' },
  { code: 'FREESHIP', big: '0₫', text: 'Phí giao hàng', note: 'Không cần đơn tối thiểu' },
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
  const [slide, setSlide] = useState(0)
  const [paused, setPaused] = useState(false)
  const [added, setAdded] = useState('')

  useEffect(() => {
    if (paused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t = setTimeout(() => setSlide((s) => (s + 1) % SLIDES.length), 6000)
    return () => clearTimeout(t)
  }, [slide, paused])

  const live = useMemo(() => products.filter((p) => p.status !== 'Tạm ẩn'), [products])
  const byName = (name: string) => live.find((p) => p.name === name)
  const cats = categoriesOf(live)
  const deals = live.filter((p) => p.current < p.base * 0.96).sort((a, b) => a.current / a.base - b.current / b.base)
  const best = [...live].sort((a, b) => (b.sold ?? 0) - (a.sold ?? 0))

  const openCategory = (name: string) => {
    setSelectedCategory(name)
    setCurrentPage('catalog')
    window.scrollTo({ top: 0 })
  }
  const go = (page: ClientPage) => {
    setCurrentPage(page)
    window.scrollTo({ top: 0 })
  }
  const copy = (code: string) => {
    navigator.clipboard?.writeText(code).catch(() => undefined)
    setCopied(code)
    setTimeout(() => setCopied(''), 1600)
  }
  const addMeal = (name: string, list: Product[]) => {
    list.forEach((p) => onAddToCart(p))
    setAdded(name)
    setTimeout(() => setAdded(''), 2000)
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

  const cur = SLIDES[slide]
  const pick = byName(cur.pick)

  return (
    <div className="sm-home">
      <section className="hx-hero" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
        {SLIDES.map((s, i) => (
          <picture key={s.img} className={`hx-photo ${i === slide ? 'on' : ''}`}>
            <source media="(max-width: 640px)" srcSet={photo(s.img, 860, 1240)} />
            <img src={photo(s.img, 2000, 1000)} alt="" fetchPriority={i === 0 ? 'high' : 'low'} />
          </picture>
        ))}
        <div className="hx-shade" />
        <div className="sm-container hx-inner">
          <div className="hx-copy" key={slide}>
            <h1>
              <span>{cur.title[0]}</span>
              <span>{cur.title[1]}</span>
            </h1>
            <p>{cur.text}</p>
            <div className="hx-cta">
              <button className="hx-btn" onClick={() => openCategory(cur.cat)}>
                {cur.cta} <ArrowRight size={19} />
              </button>
              <button className="hx-btn hx-btn-line" onClick={() => go('recommended')}>
                Xem hàng giảm giá
              </button>
            </div>
          </div>
          {pick && (
            <button className="hx-pick" key={pick.id} onClick={() => onQuickView(pick)}>
              <img src={pick.image} alt="" />
              <span>
                <b>{pick.name}</b>
                <small>{pick.unit}</small>
                <strong>{money(pick.current)}</strong>
              </span>
              <ArrowUpRight size={20} />
            </button>
          )}
          <div className="hx-dots">
            {SLIDES.map((s, i) => (
              <button key={s.img} className={i === slide ? 'on' : ''} onClick={() => setSlide(i)} aria-label={`Ảnh ${i + 1}`} />
            ))}
          </div>
        </div>
      </section>

      <section className="sm-section hx-rise">
        <div className="sm-section-head">
          <h2>Hôm nay bạn muốn ăn gì?</h2>
          <button onClick={() => go('catalog')}>
            Tất cả sản phẩm <ArrowRight size={16} />
          </button>
        </div>
        <div className="hx-bento">
          {cats.map((name) => (
            <button key={name} className="hx-tile" onClick={() => openCategory(name)}>
              {CATS[name] && <img src={photo(CATS[name].img, 900, 700)} alt="" loading="lazy" />}
              <span>
                <b>{name}</b>
                <small>{CATS[name]?.line}</small>
              </span>
              <i>
                <ArrowUpRight size={20} />
              </i>
            </button>
          ))}
        </div>
      </section>

      {deals.length > 0 && (
        <section className="hx-deals hx-rise">
          <div className="sm-section-head">
            <h2>Giá tốt hôm nay</h2>
            <button onClick={() => go('recommended')}>
              Xem tất cả <ArrowRight size={16} />
            </button>
          </div>
          {grid(deals.slice(0, 5))}
        </section>
      )}

      <section className="sm-section hx-rise">
        <div className="sm-section-head">
          <h2>Nấu gì cho nhanh?</h2>
          <span className="hx-head-note">
            <ChefHat size={18} /> Chạm một lần, đủ nguyên liệu
          </span>
        </div>
        <div className="hx-meals">
          {MEALS.map((m) => {
            const list = m.items.map(byName).filter((p): p is Product => !!p && p.stock > 0)
            if (!list.length) return null
            return (
              <article key={m.name} className="hx-meal">
                <div className="hx-meal-photo">
                  <img src={photo(m.img, 800, 640)} alt={m.name} loading="lazy" />
                  <span>{m.time}</span>
                </div>
                <div className="hx-meal-body">
                  <h3>{m.name}</h3>
                  <div className="hx-ings">
                    {list.map((p) => (
                      <button key={p.id} onClick={() => onQuickView(p)} title={p.name}>
                        <img src={p.image} alt="" loading="lazy" />
                        <small>{p.name}</small>
                      </button>
                    ))}
                  </div>
                  <button className="hx-meal-add" onClick={() => addMeal(m.name, list)}>
                    {added === m.name ? (
                      <>
                        <Check size={18} /> Đã thêm vào giỏ
                      </>
                    ) : (
                      <>
                        <Plus size={18} /> Thêm {list.length} món
                        <b>{money(list.reduce((s, p) => s + p.current, 0))}</b>
                      </>
                    )}
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      </section>

      <section className="sm-section hx-rise">
        <div className="sm-section-head">
          <h2>Được mua nhiều nhất</h2>
          <button onClick={() => go('bestsellers')}>
            Xem tất cả <ArrowRight size={16} />
          </button>
        </div>
        {grid(best.slice(0, 10))}
      </section>

      <section className="hx-promo hx-rise">
        <img src={photo('1566385101042-1a0aa0c1268c', 1800, 900)} alt="" loading="lazy" />
        <div className="hx-promo-inner">
          <h2>Lấy mã, đi chợ rẻ hơn</h2>
          <div className="hx-codes">
            {CODES.map((c) => (
              <button key={c.code} onClick={() => copy(c.code)}>
                <strong>{c.big}</strong>
                <span>
                  <b>{c.text}</b>
                  <small>{c.note}</small>
                </span>
                <em>
                  {copied === c.code ? <Check size={14} /> : <Copy size={14} />}
                  {copied === c.code ? 'Đã chép' : c.code}
                </em>
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="sm-trust hx-rise">
        <div>
          <Truck size={24} />
          <b>Giao trong 2 giờ</b>
          <small>Từ 7h đến 21h mỗi ngày</small>
        </div>
        <div>
          <ShieldCheck size={24} />
          <b>Không tươi, hoàn tiền</b>
          <small>Báo trong 24 giờ</small>
        </div>
        <div>
          <Wallet size={24} />
          <b>Trả tiền kiểu nào cũng được</b>
          <small>Tiền mặt, MoMo, VietQR</small>
        </div>
        <div>
          <RefreshCcw size={24} />
          <b>Hàng mới mỗi sáng</b>
          <small>Không để qua ngày</small>
        </div>
      </section>
    </div>
  )
}
