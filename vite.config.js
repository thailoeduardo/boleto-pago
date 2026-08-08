import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

const r = (p) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  plugins: [
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: [
        'favicon.svg',
        'apple-touch-icon.png',
        'icons/pwa-192x192.png',
        'icons/pwa-512x512.png',
        'icons/maskable-512x512.png',
      ],
      manifest: {
        name: 'Boleto Pago',
        short_name: 'Boleto Pago',
        description:
          'Seu controle financeiro pessoal — receitas, despesas e boletos, com suporte offline.',
        lang: 'pt-BR',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#f0fdf4',
        theme_color: '#10b981',
        categories: ['finance', 'productivity'],
        icons: [
          { src: 'icons/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'icons/maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest,woff2,woff,ttf,eot}'],
        navigateFallback: '/index.html',
        cleanupOutdatedCaches: true,
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
      },
      // SW desativado em dev: evita cache obsoleto (CSS/JS antigos) e flash de
      // página sem estilo durante o desenvolvimento. O build de produção mantém o PWA.
      devOptions: {
        enabled: false,
      },
    }),
  ],
  build: {
    // MPA: cada tela é um HTML real na raiz
    rollupOptions: {
      input: {
        index: r('index.html'),
        login: r('login.html'),
        lancamentos: r('lancamentos.html'),
        categorias: r('categorias.html'),
        contas: r('contas.html'),
        relatorios: r('relatorios.html'),
        configuracoes: r('configuracoes.html'),
      },
      output: {
        // Vendors em chunks separados: mudam raramente, então ficam em cache
        // no navegador/PWA entre deploys (o app em si é o que muda todo dia).
        manualChunks(id) {
          if (id.includes('/node_modules/alpinejs/')) return 'vendor-alpine';
          if (id.includes('/node_modules/@supabase/')) return 'vendor-supabase';
          if (id.includes('/node_modules/chart.js/')) return 'vendor-charts';
        },
      },
    },
  },
  server: {
    port: 5173,
  },
});
