import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'Roll Call — Attendance Management System',
        short_name: 'Roll Call',
        description: 'Smart attendance management for Class Representatives and Faculty.',
        theme_color: '#2F6E52',
        background_color: '#F3EFE1',
        display: 'standalone',
        start_url: '/login',
        scope: '/',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Cache the app shell so it opens instantly on repeat visits.
        // Firestore data itself is NOT cached here — attendance data always
        // comes fresh from the network, so nobody sees stale numbers.
        globPatterns: ['**/*.{js,css,html,svg,png,ico}'],
      },
    }),
  ],
  build: {
    cssMinify: false,
  },
})
