"""Tên hiển thị, ảnh, quy cách và giá niêm yết cho cửa hàng.

FreshRetailNet-50K ẩn danh tên hàng và danh mục (chỉ có mã số) và không có giá tiền, nên để web trông như một cửa hàng
thật, mỗi nhóm hàng FRN được gán một ngành hàng tươi và mỗi chuỗi (cửa hàng × sản phẩm) được gán một mặt hàng minh họa
theo thứ tự lượng bán. Lịch sử bán, giờ hết hàng, mức giá δ và mọi khuyến nghị của model V5 vẫn là của chuỗi thật;
trang quản trị luôn hiện mã FRN gốc bên cạnh.
"""
from __future__ import annotations

from urllib.parse import quote

IMG = "https://www.themealdb.com/images/ingredients/{}.png"

# mã nhóm hàng FRN → (tên ngành hàng, biểu tượng ngắn, cách bảo quản, số ngày dùng tốt nhất)
CATEGORIES: dict[int, tuple[str, str, str, int]] = {
    4: ("Rau lá", "🥬", "Ngăn mát 2–6°C, để nguyên bao", 3),
    16: ("Trái cây", "🍓", "Nơi thoáng mát hoặc ngăn mát", 5),
    20: ("Thịt tươi", "🥩", "Ngăn mát 0–4°C, dùng trong ngày hoặc cấp đông", 2),
    29: ("Hải sản", "🐟", "Ngăn mát 0–2°C hoặc cấp đông", 2),
    10: ("Củ quả", "🥕", "Nơi khô ráo, thoáng mát", 7),
    21: ("Nấm & gia vị", "🍄", "Ngăn mát 2–6°C", 5),
}

# (tên, tên ảnh, quy cách, giá niêm yết đ)
ITEMS: dict[int, list[tuple[str, str, str, int]]] = {
    4: [("Cải bó xôi", "Spinach", "Túi 500g", 22000), ("Bắp cải trắng", "Cabbage", "Bắp ~1kg", 18000),
        ("Xà lách lô lô", "Lettuce", "Túi 300g", 19000), ("Cải xoăn kale", "Kale", "Túi 300g", 32000),
        ("Bông cải xanh", "Broccoli", "Túi 500g", 35000), ("Hành lá", "Spring Onions", "Bó 100g", 8000),
        ("Hành boa-rô", "Leek", "Túi 500g", 29000), ("Cần tây", "Celery", "Bó 500g", 26000)],
    16: [("Chuối già", "Banana", "Nải ~1kg", 28000), ("Táo đỏ", "Apples", "Túi 1kg", 69000),
         ("Cam sành", "Orange", "Túi 1kg", 39000), ("Dâu tây", "Strawberries", "Hộp 250g", 89000),
         ("Bơ sáp", "Avocado", "Túi 1kg", 55000), ("Lê xanh", "Pears", "Túi 1kg", 59000),
         ("Đào vàng", "Peaches", "Hộp 500g", 79000), ("Việt quất", "Blueberries", "Hộp 125g", 69000)],
    20: [("Nạc vai heo", "Pork", "Khay 500g", 75000), ("Thịt heo xay", "Minced Pork", "Khay 500g", 62000),
         ("Thăn bò", "Beef", "Khay 300g", 129000), ("Bò xay", "Minced Beef", "Khay 300g", 89000),
         ("Gà ta nguyên con", "Chicken", "Con ~1,2kg", 159000), ("Đùi gà góc tư", "Chicken Thighs", "Khay 500g", 49000),
         ("Vịt nguyên con", "Duck", "Con ~1,8kg", 145000), ("Ba chỉ xông khói", "Bacon", "Gói 200g", 69000)],
    29: [("Cá hồi phi lê", "Salmon", "Khay 300g", 189000), ("Tôm thẻ bóc nõn", "Prawns", "Khay 300g", 119000),
         ("Cá thu cắt khúc", "Mackerel", "Khay 500g", 139000), ("Cá ngừ phi lê", "Tuna", "Khay 300g", 99000),
         ("Cá tuyết phi lê", "Cod", "Khay 300g", 169000), ("Cá basa phi lê", "White Fish Fillets", "Khay 500g", 59000),
         ("Hàu sữa", "Oysters", "Túi 1kg", 89000), ("Cá lóc phi lê", "Haddock", "Khay 500g", 85000)],
    10: [("Cà rốt", "Carrots", "Túi 500g", 15000), ("Cà chua", "Tomatoes", "Túi 500g", 19000),
         ("Dưa leo", "Cucumber", "Túi 500g", 15000), ("Khoai tây", "Potatoes", "Túi 1kg", 32000),
         ("Hành tây", "Onions", "Túi 500g", 17000), ("Bí đỏ", "Pumpkin", "Trái ~1kg", 25000),
         ("Cà tím", "Aubergine", "Túi 500g", 18000), ("Ớt chuông đỏ", "Red Pepper", "Túi 300g", 29000)],
    21: [("Nấm mỡ trắng", "Mushrooms", "Hộp 200g", 35000), ("Nấm đông cô tươi", "Shiitake Mushrooms", "Hộp 200g", 39000),
         ("Tỏi ta", "Garlic", "Túi 200g", 18000), ("Hành tím", "Shallots", "Túi 200g", 16000),
         ("Chanh vàng", "Lemon", "Túi 500g", 45000), ("Chanh không hạt", "Lime", "Túi 500g", 19000),
         ("Ớt xanh", "Green Chilli", "Túi 100g", 9000), ("Đậu que", "Green Beans", "Túi 500g", 22000)],
}


def build_index(products: list[dict]) -> dict[str, dict]:
    """Gán mặt hàng minh họa cho từng chuỗi: trong mỗi nhóm, chuỗi bán nhiều nhất nhận mặt hàng đầu danh sách."""
    out, seen = {}, {}
    for p in sorted(products, key=lambda p: (p["category"], -(p["stats"]["sales_90d"] or 0))):
        c = p["category"]; i = seen.get(c, 0); seen[c] = i + 1
        cat = CATEGORIES.get(c, (f"Nhóm {c}", "🛒", "Ngăn mát", 3))
        items = ITEMS.get(c, [])
        name, img, unit, price = items[i % len(items)] if items else (f"Sản phẩm {p['product_id']}", "", "Gói", 30000)
        out[p["id"]] = dict(name=name, image=IMG.format(quote(img)) if img else "", unit=unit, price=price,
                            category=cat[0], icon=cat[1], storage=cat[2], shelf_days=cat[3])
    return out
