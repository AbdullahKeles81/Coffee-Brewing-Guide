import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeManifestIcons: false,
        manifest: {
          name: 'Drip & Ratio',
          short_name: 'Drip & Ratio',
          description:
            'Artisan filter coffee brewing companion with interactive ratio calculator, pour-over recipes, live 3D brew timer, and 1:1 notebook sticker studio.',
          theme_color: '#fcf9f4',
          background_color: '#fcf9f4',
          display: 'standalone',
          orientation: 'portrait-primary',
          start_url: '/',
          icons: [192, 512].flatMap((size) =>
            (['any', 'maskable'] as const).map((purpose) => ({
              src: `icons/icon-${size}.png`,
              sizes: `${size}x${size}`,
              type: 'image/png',
              purpose,
            }))
          ),
        },
        workbox: {
          globIgnores: ['**/og-cover.jpg', '**/icon-512.png'],
          globPatterns: ['**/*.{js,css,html,ico,png,jpg,jpeg,svg,webp,woff2}'],
          maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
          navigateFallbackDenylist: [/^\/api\//],
          runtimeCaching: [
            {
              urlPattern: ({ sameOrigin, url }) => sameOrigin && /^\/audio\/[^/]+\.mp3$/i.test(url.pathname),
              handler: 'CacheFirst',
              options: {
                cacheName: 'brew-music',
                rangeRequests: true,
                cacheableResponse: { statuses: [200] },
                expiration: { maxEntries: 8 },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-stylesheets',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-webfonts',
                expiration: {
                  maxEntries: 20,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
      }),
    ],
    server: {
      proxy: {
        '/api': 'http://127.0.0.1:8787',
      },
    },
  };
});
