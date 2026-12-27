import React from 'react'
import { Leaf, MapPin, Clock3 } from 'lucide-react'
import type { ClientPage } from '../../types'

interface ClientFooterProps {
  setCurrentPage: (page: ClientPage) => void
  onSwitchToAdmin: () => void
}

export const ClientFooter: React.FC<ClientFooterProps> = ({ setCurrentPage, onSwitchToAdmin }) => (
  <footer className="sm-footer">
    <div className="sm-container sm-footer-grid">
      <div>
        <div className="sm-logo sm-logo-light">
          <span className="sm-logo-mark">
            <Leaf size={20} />
          </span>
          <span className="sm-logo-text">
            ShopMart<small>Tươi ngon mỗi ngày</small>
          </span>
        </div>
        <p>Siêu thị thực phẩm tươi online: rau củ, trái cây, thịt cá nhập mỗi sáng, giao tận nhà trong 2 giờ.</p>
      </div>
      <div>
        <h4>Mua sắm</h4>
        <button onClick={() => setCurrentPage('catalog')}>Tất cả sản phẩm</button>
        <button onClick={() => setCurrentPage('recommended')}>Ưu đãi hôm nay</button>
        <button onClick={() => setCurrentPage('bestsellers')}>Bán chạy</button>
      </div>
      <div>
        <h4>Hỗ trợ</h4>
        <span>Chính sách đổi trả 24 giờ</span>
        <span>Giao hàng & phí ship</span>
        <span>Thanh toán COD, MoMo, VietQR</span>
      </div>
      <div>
        <h4>Liên hệ</h4>
        <span>
          <Clock3 size={14} /> 7:00 – 21:00 mỗi ngày
        </span>
        <span>
          <MapPin size={14} /> TP. Hồ Chí Minh
        </span>
      </div>
    </div>
    <div className="sm-container sm-footer-bottom">
      <span>© 2026 ShopMart, website demo phục vụ nghiên cứu, không bán hàng thật</span>
      <button onClick={onSwitchToAdmin}>Dành cho quản lý cửa hàng</button>
    </div>
  </footer>
)
