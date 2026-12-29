import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { apiProxy } from '../tooling/vite/api-proxy.ts'
import { ngrokAccess } from '../tooling/vite/ngrok-access.ts'

/**
 * Admin portal dev server. It runs on its own port (5174) so it never shares
 * an origin — and therefore storage or cookies — with the public web app.
 * API calls go to the backend through the /api proxy, so the portal and the
 * API share one origin (the refresh cookie is SameSite=Strict).
 *
 * SIMBIZ_API_PROXY_TARGET points the proxy at another local API (default
 * http://127.0.0.1:4001).
 *
 * ngrok (testing only, DEC-0038): `ngrok http 5174` serves the portal through
 * a tunnel with no URL to configure. The shared plugin accepts localhost and
 * exactly the tunnels the local ngrok agent reports as live; any other host
 * gets 403. API calls stay on the tunnel's origin and go through the proxy.
 */
const apiTarget = process.env.SIMBIZ_API_PROXY_TARGET ?? 'http://127.0.0.1:4001'

export default defineConfig({
  plugins: [react(), ngrokAccess()],
  server: {
    port: 5174,
    strictPort: true,
    proxy: {
      '/api': apiProxy(apiTarget, { changeOrigin: false }),
    },
  },
  preview: {
    port: 4174,
    proxy: {
      '/api': apiProxy(apiTarget, { changeOrigin: false }),
    },
  },
})
