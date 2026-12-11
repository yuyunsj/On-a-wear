import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { loadEnv } from 'vite'
import { defineConfig } from 'vitest/config'

export default defineConfig(({ mode }) => {
  const projectRoot = fileURLToPath(new URL('..', import.meta.url))
  const { BACKEND_PORT } = loadEnv(mode, projectRoot, 'BACKEND_PORT')
  const { BACKEND_URL } = loadEnv(mode, import.meta.dirname, 'BACKEND_URL')

  return {
    plugins: [react(), tailwindcss()],
    server: { proxy: { '/api': BACKEND_URL || `http://127.0.0.1:${BACKEND_PORT || '8080'}` } },
    test: { environment: 'jsdom', globals: true, setupFiles: './src/test/setup.ts' },
  }
})
