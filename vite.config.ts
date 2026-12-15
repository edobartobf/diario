import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// L'app è pubblicata su https://edobartobf.github.io/diario/
const BASE = '/diario/'

export default defineConfig({
  base: BASE,
  plugins: [
    vue(),
    VitePWA({
      // Service worker scritto a mano: serve per ricevere testo, foto e vocali dal menu "Condividi" (POST multipart)
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      includeAssets: ['apple-touch-icon.png', 'icona-192.png', 'icona-512.png'],
      manifest: {
        name: 'Diario',
        short_name: 'Diario',
        description: 'Note sui libri che leggi, e un diario',
        lang: 'it',
        start_url: BASE,
        scope: BASE,
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#1b1d23',
        theme_color: '#1b1d23',
        icons: [
          { src: 'icona-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icona-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icona-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [{ name: 'Diario', short_name: 'Diario', url: `${BASE}#/diario` }],
        share_target: {
          action: `${BASE}condividi`,
          method: 'POST',
          enctype: 'multipart/form-data',
          params: {
            title: 'title',
            text: 'text',
            url: 'url',
            files: [{ name: 'file', accept: ['image/*', 'audio/*', 'application/pdf', '.pdf'] }],
          },
        },
      },
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // pdf.js (1,7 MB) serve solo per importare dal Kindle: si scarica quando serve, non all'installazione
        globIgnores: ['**/pdf*.js', '**/pdf*.mjs'],
      },
      devOptions: { enabled: false },
    }),
  ],
})
