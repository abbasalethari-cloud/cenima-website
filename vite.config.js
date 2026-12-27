import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: '/cenima-website/',
  plugins: [react()],
  build: {
    sourcemap: false,
    minify: 'esbuild',
  },
});
