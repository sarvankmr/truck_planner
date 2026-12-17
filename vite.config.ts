import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' so the build runs from any folder or static host
export default defineConfig({
  base: './',
  plugins: [react()],
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 }
});
