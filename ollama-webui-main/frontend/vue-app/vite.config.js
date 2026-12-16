import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// Proxy same-origin: el navegador llama a /api/chat en el puerto 8080
// y Vite lo redirige al endpoint local de Ollama (127.0.0.1 = localhost).
const OLLAMA_TARGET = 'http://127.0.0.1:11434'
const BACKEND_TARGET = 'http://127.0.0.1:8000'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    vue(),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    },
  },
  server: {
    host: '0.0.0.0',
    port: 8080,
    strictPort: true,
    proxy: {
      '/api/chat': {
        target: OLLAMA_TARGET,
        changeOrigin: true,
        // Ollama rechaza con 403 peticiones con un Origin no permitido.
        // Al redirigir desde el mismo origen de Vite se elimina para evitar CORS.
        configure(proxy) {
          proxy.on('proxyReq', (proxyRequest) => {
            proxyRequest.removeHeader('origin')
            proxyRequest.removeHeader('referer')
          })
        },
      },
      '/api': {
        target: BACKEND_TARGET,
        changeOrigin: true,
      },
    },
  },
})
