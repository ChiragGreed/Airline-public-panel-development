import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
const configuredBase = process.env.CALLING_APP_BASE_PATH ?? (process.env.NODE_ENV === 'production' ? '/1to1callingapp/' : '/');
const base = configuredBase.startsWith('/') ? configuredBase : `/${configuredBase}`;
const baseUrl = base.endsWith('/') ? base : `${base}/`;
const backend = process.env.CALLING_APP_DEV_BACKEND ?? 'http://127.0.0.1:5000';
export default defineConfig({
  base: baseUrl,
  plugins: [react(), tailwindcss()],
  server: {
    ...(process.env.CALLING_APP_E2E === 'true' ? { hmr: false } : {}),
    port: 5173, strictPort: true,
    proxy: Object.fromEntries(['/health', '/api', '/socket.io'].map((path) => [
      path,
      { target: backend, ...(path === '/socket.io' ? { ws: true } : {}) },
    ])),
  },
});
