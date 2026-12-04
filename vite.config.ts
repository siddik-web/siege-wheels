import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  // Set BASE_PATH=/siege-wheels/ when building for a GitHub Pages project site.
  base: process.env.BASE_PATH ?? '/',
  build: { chunkSizeWarningLimit: 2000 },
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Siege Wheels',
        short_name: 'Siege Wheels',
        description: 'Turn-based artillery duels between castles on wheels.',
        theme_color: '#1b2a41',
        background_color: '#1b2a41',
        display: 'fullscreen',
        orientation: 'landscape',
        start_url: '.',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff2}'], maximumFileSizeToCacheInBytes: 4_000_000 }
    })
  ]
});
