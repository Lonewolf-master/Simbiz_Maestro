import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vite'
import { apiProxy } from '../tooling/vite/api-proxy.ts'
import { linkPreview } from '../tooling/vite/link-preview.ts'
import { ngrokAccess } from '../tooling/vite/ngrok-access.ts'

/** SIMBIZ_API_PROXY_TARGET points the /api proxy at another local API (default http://127.0.0.1:4001). */
const apiTarget = process.env.SIMBIZ_API_PROXY_TARGET ?? 'http://127.0.0.1:4001'

export default defineConfig({
  plugins: [
    react(),
    // Host check and CORS: localhost plus the ngrok tunnels live on this
    // machine, read from the ngrok agent; no tunnel URL to configure.
    ngrokAccess(),
    // Shared /product/… and /store/… links carry Open Graph tags, so WhatsApp
    // and other apps show the product photo or store cover (DEC-0059).
    linkPreview({ apiTarget }),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'SiMBBiZ — Local stores, one place',
        short_name: 'SiMBBiZ',
        description:
          'Discover products from local stores. Browse, follow your favourite stores and contact vendors directly.',
        theme_color: '#07070a',
        background_color: '#07070a',
        display: 'standalone',
        start_url: '/',
        scope: '/',
        icons: [
          {
            src: '/icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icons/icon-maskable-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'maskable',
          },
          {
            src: '/icons/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
          {
            src: '/app-icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any',
          },
        ],
      },
    }),
  ],
  server: {
    proxy: {
      '/api': apiProxy(apiTarget),
    },
  },
})
