import { resolve } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    lib: {
      entry: resolve(__dirname, 'src/index.ts'),
      name: 'LinkedArtNetwork',
      formats: ['es', 'umd'],
      fileName: (format) =>
        format === 'es' ? 'linked-art-network.js' : 'linked-art-network.umd.cjs',
    },
    sourcemap: true,
    target: 'es2022',
  },
});
