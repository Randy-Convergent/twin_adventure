/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { inkPlugin } from './tools/vite/ink-plugin.ts';
import pkg from './package.json' with { type: 'json' };

export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [
    inkPlugin(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icons/*.png', 'robots.txt'],
      // send the family sign-in along when fetching the manifest, in case it isn't open to everyone
      useCredentials: true,
      manifest: {
        name: 'Twin Adventure',
        short_name: 'Twin Adventure',
        description: 'Find Lilly! A neighborhood adventure.',
        display: 'fullscreen',
        orientation: 'landscape',
        background_color: '#1d1b2e',
        theme_color: '#1d1b2e',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,jpg,json,tmj,mp3,ogg,webmanifest}'],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
      },
    }),
  ],
  build: { chunkSizeWarningLimit: 2000 },
  test: { include: ['tests/unit/**/*.test.ts'] },
});
