/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { viteSingleFile } from 'vite-plugin-singlefile'

// `npm run build`          -> dist/  : the real app (installable, works offline) for GitHub Pages
// `npm run build:preview`  -> one self-contained HTML file for the claude.ai preview link
export default defineConfig(({ mode }) => ({
  base: './',
  define: { __BUILD_DATE__: JSON.stringify(new Date().toISOString().slice(0, 16).replace('T', ' ')) },
  plugins: [
    react(),
    tailwindcss(),
    ...(mode === 'preview-single'
      ? [viteSingleFile()]
      : [VitePWA({
          registerType: 'autoUpdate',
          injectRegister: false,
          includeAssets: ['apple-touch-icon.png', 'favicon.png'],
          manifest: {
            name: 'Budget',
            short_name: 'Budget',
            description: 'Personal PKR budget: months, card bill, Sadqa, plan and debts. Data stays on this device.',
            theme_color: '#8C1D40',
            background_color: '#F3F5FA',
            display: 'standalone',
            start_url: './',
            scope: './',
            icons: [
              { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
              { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
              { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
            ],
          },
          workbox: { skipWaiting: true, clientsClaim: true, cleanupOutdatedCaches: true, globPatterns: ['**/*.{js,css,html,png,svg,webmanifest}', '**/nunito-latin-wght-normal-*.woff2'] },
        })]),
  ],
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
}))
