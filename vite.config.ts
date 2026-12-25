import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// TV apps are file:// inside the .ipk: base './' makes every asset relative.
export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    outDir: 'dist',
    // Old webOS (3/4) runs Chromium ~2015-2017: keep output ES2015-safe.
    target: 'es2015',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 1500,
  },
});
