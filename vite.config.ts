import { defineConfig } from 'vitest/config';
import { pwa } from './tools/pwa/plugin.ts';

// The site is served from https://<user>.github.io/kuluar/, so every URL is
// prefixed with /kuluar/. TVs have an old WebView: the output is lowered to
// Chrome 90, and tsconfig's `lib` keeps newer built-ins out of the source.
export default defineConfig({
  base: '/kuluar/',
  plugins: [pwa()],
  build: { target: 'chrome90' },
  test: { include: ['src/**/*.test.ts', 'tools/**/*.test.ts'] },
});
