import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Dukung fleksibilitas target backend lokal dan konfigurasi environment
const backendTarget = process.env.VITE_BACKEND_URL || process.env.BACKEND_PROXY_TARGET || `http://127.0.0.1:${process.env.BACKEND_PORT || '3100'}`

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: { host: '127.0.0.1', proxy: { '/api/v1': backendTarget } },
  preview: { proxy: { '/api/v1': backendTarget } },
})
