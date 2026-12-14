import { resolve } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  root: resolve(__dirname, 'demo'),
  base: './',
  resolve: {
    alias: {
      '@micropasts/linked-art-network': resolve(__dirname, 'src/index.ts'),
    },
  },
  build: {
    outDir: resolve(__dirname, 'dist-demo'),
    emptyOutDir: true,
    target: 'es2022',
    sourcemap: true,
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'demo/index.html'),
        docs: resolve(__dirname, 'demo/docs.html'),
        api: resolve(__dirname, 'demo/api.html'),
      },
    },
  },
});
