import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { loadEnv } from 'vite'
import { defineConfig } from 'vitest/config'

export default defineConfig(({ mode }) => {
  const { BACKEND_URL = 'http://localhost:8080' } = loadEnv(mode, import.meta.dirname, '')
  return {
    plugins: [react(), tailwindcss()],
    server: { proxy: { '/api': BACKEND_URL } },
    test: { environment: 'jsdom', globals: true, setupFiles: './src/test/setup.ts' },
  }
})
