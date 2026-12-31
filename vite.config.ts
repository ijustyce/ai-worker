/// <reference types="vitest/config" />
import path from 'path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import { playwright } from '@vitest/browser-playwright'

// https://vite.dev/config/
export default defineConfig({
  build: {
    outDir: 'apps/dist',
    emptyOutDir: true,
  },
  plugins: [
    tanstackRouter({
      target: 'react',
      autoCodeSplitting: true,
    }),
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    proxy: {
      // 将 /api 请求转发到本地 Go 后端，可用 API_PROXY_TARGET 覆盖目标地址。
      // 注意：本机 8080 已被 llama.cpp 占用（会返回 401 Invalid API Key），
      // ai-notes 后端当前监听 18080。
      '/api': {
        target: process.env.API_PROXY_TARGET ?? 'http://localhost:18080',
        changeOrigin: true,
      },
    },
  },
  optimizeDeps: {
    include: [
      '@radix-ui/react-dropdown-menu',
      'react-day-picker/locale',
      '@tanstack/react-query',
    ],
  },
  test: {
    silent: 'passed-only',
    unstubEnvs: true,
    setupFiles: ['./src/test/setup.ts'],
    browser: {
      enabled: true,
      provider: playwright(),
      instances: [{ browser: 'chromium' }],
    },
    coverage: {
      // include: ['src/**/*.{js,jsx,ts,tsx}'], // Uncomment to expand the report to all src/**/* so untested modules appear as 0% coverage.
      exclude: [
        'src/components/ui/**',
        'src/assets/**',
        'src/tanstack-table.d.ts',
        'src/routeTree.gen.ts',
        'src/test-utils/**',
        'src/routes/**',
      ],
    },
  },
})
