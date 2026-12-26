import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // relative asset paths: required for an itch.io zip
  build: { chunkSizeWarningLimit: 2000, assetsInlineLimit: 0 },
});
