import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  base: '/bus-3d-ticket-booking/',
  build: { outDir: 'dist', assetsInlineLimit: 0 },
})
