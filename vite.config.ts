import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
// Khi chạy `npm run dev`, mọi lời gọi /api được chuyển sang backend FastAPI ở cổng 8000
export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/api': 'http://localhost:8000' } },
})
