import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import pkg from './package.json' with { type: 'json' }

export default defineConfig({
  base: './',
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'database', test: /node_modules[/\\](dexie|zod)[/\\]/ },
            { name: 'calendar', test: /node_modules[/\\](react-day-picker|date-fns)[/\\]/ },
          ],
        },
      },
    },
  },
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      includeManifestIcons: false,
      manifest: {
        id: './',
        name: 'Beer Pawns',
        short_name: 'Beer Pawns',
        lang: 'ru',
        description: 'Турниры шахматного клуба Beer Pawns Chess Club',
        start_url: './',
        scope: './',
        display: 'standalone',
        theme_color: '#f8f8f7',
        background_color: '#f8f8f7',
        icons: [192, 512].map((size) => ({
          src: 'icon-' + size + '.png',
          sizes: size + 'x' + size,
          type: 'image/png',
        })),
      },
      workbox: { navigateFallback: 'index.html', globPatterns: ['**/*.{html,js,css,png,woff2}'] },
    }),
  ],
})
