import { defineConfig } from 'vite';
import { resolve } from 'path';

export default defineConfig({
  base: './',
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        app: resolve(__dirname, 'app.html'),
      },
    },
    chunkSizeWarningLimit: 1500,
  },
  server: { host: true, port: 5180 },
  preview: { host: true, port: 4180 },
});
