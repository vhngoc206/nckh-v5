# Điểm vào cho Vercel: Vercel chạy file này như một hàm Python (ASGI) và chuyển mọi đường dẫn /api/* vào đây
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from backend.app.main import app  # noqa: E402,F401
