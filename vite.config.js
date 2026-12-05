import { fileURLToPath, URL } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig(({ mode }) => {
  // Load env file based on `mode` in the current working directory.
  const env = loadEnv(mode, process.cwd(), '')
  const isDevelopment = mode !== 'production'

  return {
    plugins: [vue()],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    // Only include server config for development
    ...(isDevelopment && {
      server: {
        port: 5173,
        open: true,
        proxy: {
          '/api': {
            // The Rust API serves everything under /api/v1, so no path rewriting.
            target: env.VITE_DEV_PROXY_TARGET || 'http://localhost:8080',
            changeOrigin: true,
          },
        },
      },
    }),
    build: {
      outDir: 'dist',
      rollupOptions: {
        output: {
          manualChunks: {
            vendor: ['vue', 'vue-router', 'pinia'],
          },
        },
      },
    },
  }
})
