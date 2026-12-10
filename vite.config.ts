import { defineConfig } from 'vitest/config';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';

import fs from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';
import { buildIdentity, resolveBase } from './src/buildBase';

// GitHub Pages project site: https://nobody174.github.io/drum-bass/ (classic).
// The redesign preview is built with DRUMBASS_BASE=/drum-bass/redesign/ (own PWA scope).
const BASE = resolveBase(process.env.DRUMBASS_BASE);
const ID = buildIdentity(BASE);
const P = ID.iconPrefix; // '' for classic: every icon path below is then exactly the classic one

/** Preview builds only: emit the tinted icon set and point the HTML at it. No-op for the classic build. */
function previewIdentity(): Plugin {
  const dir = path.resolve(__dirname, 'assets/preview-icons');
  return {
    name: 'drumbass-preview-identity',
    apply: 'build',
    generateBundle() {
      if (!ID.isPreview) return;
      for (const f of fs.readdirSync(dir)) this.emitFile({ type: 'asset', fileName: f, source: fs.readFileSync(path.join(dir, f)) });
    },
    transformIndexHtml(html) {
      if (!ID.isPreview) return html;
      return html
        .replace(/(href="[^"]*?)favicon\.svg"/, '$1' + P + 'favicon.svg"')
        .replace(/(href="[^"]*?)apple-touch-icon\.png"/, '$1' + P + 'apple-touch-icon.png"')
        .replace(/<title>[^<]*<\/title>/, '<title>' + ID.name + '</title>');
    },
  };
}

export default defineConfig({
  base: BASE,
  plugins: [
    preact(),
    previewIdentity(),
    VitePWA({
      // autoUpdate: single-user app, so a new deploy silently installs and takes over on the next
      // launch (skipWaiting + clientsClaim). A "prompt" flow can be added later if mid-song reloads matter.
      registerType: 'autoUpdate',
      includeAssets: [`${P}favicon.svg`, `${P}apple-touch-icon.png`],
      manifest: {
        name: ID.name,
        short_name: ID.shortName,
        description: 'Drum learning app for e-drum kits (Web MIDI).',
        display: 'standalone',
        orientation: 'any',
        background_color: '#0d0d0f',
        theme_color: '#0d0d0f',
        start_url: BASE,
        scope: BASE,
        id: BASE,
        icons: [
          { src: `${P}pwa-192x192.png`, sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: `${P}pwa-512x512.png`, sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: `${P}maskable-512x512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Precache the whole built app incl. self-hosted fonts so it works offline after first load.
        globPatterns: ['**/*.{js,css,html,svg,png,webp,ico,woff,woff2,webmanifest}'],
        navigateFallback: `${BASE}index.html`,
        cleanupOutdatedCaches: true,
        // Audio/large user data lives in IndexedDB, not here, but keep headroom for font files.
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts', 'scripts/**/*.test.mjs'],
  },
});
