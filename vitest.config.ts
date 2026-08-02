import { defineConfig } from 'vitest/config';
import { resolve } from 'path';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['packages/**/*.{test,spec}.ts', 'src/**/*.{test,spec}.ts', 'scripts/**/*.{test,spec}.ts']
  },
  resolve: {
    alias: {
      '@sanmap/shared': resolve(__dirname, 'packages/shared/src'),
      '@sanmap/gta-assets': resolve(__dirname, 'packages/gta-assets/src'),
      '@sanmap/samp-map': resolve(__dirname, 'packages/samp-map/src'),
      '@renderer': resolve(__dirname, 'src/renderer/src')
    }
  }
});
