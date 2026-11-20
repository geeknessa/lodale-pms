import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

function maskPublicKey(val) {
  if (!val) return 'missing'
  const m = String(val).match(/^(pk_test_|pk_live_)/)
  return `defined (${m ? m[1] : 'key_'}...${String(val).slice(-4)})`
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'lodale-env-banner',
        configureServer() {
          console.log('[Lodale Web Env]', {
            VITE_DATA_MODE: env.VITE_DATA_MODE || 'live',
            VITE_API_BASE_URL: env.VITE_API_BASE_URL || 'http://localhost:5050/api',
            VITE_PAYMENTS_PROVIDER: env.VITE_PAYMENTS_PROVIDER || (env.VITE_DATA_MODE === 'mock' ? 'mock' : 'paystack'),
            VITE_IDENTITY_PROVIDER: env.VITE_IDENTITY_PROVIDER || (env.VITE_DATA_MODE === 'mock' ? 'mock' : 'live'),
            VITE_PAYSTACK_PUBLIC_KEY: maskPublicKey(env.VITE_PAYSTACK_PUBLIC_KEY),
          })
        },
      },
    ],
    server: {
      proxy: {
        '/uploads': {
          target: 'http://localhost:5050',
          changeOrigin: true,
        },
      },
    },
    build: {
      sourcemap: 'hidden',
    },
  }
})
