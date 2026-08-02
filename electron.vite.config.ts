import { resolve } from 'path';
import { defineConfig, externalizeDepsPlugin } from 'electron-vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
    resolve: {
      alias: {
        '@sanmap/shared': resolve(__dirname, 'packages/shared/src'),
        '@sanmap/gta-assets': resolve(__dirname, 'packages/gta-assets/src'),
        '@sanmap/samp-map': resolve(__dirname, 'packages/samp-map/src')
      }
    },
    build: {
      rollupOptions: {
        input: {
          index: resolve(__dirname, 'src/main/index.ts')
        }
      }
    }
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    resolve: {
      alias: {
        '@sanmap/shared': resolve(__dirname, 'packages/shared/src')
      }
    },
    build: {
      rollupOptions: {
        input: {
          index: resolve(__dirname, 'src/preload/index.ts')
        }
      }
    }
  },
  renderer: {
    root: 'src/renderer',
    resolve: {
      alias: {
        '@renderer': resolve(__dirname, 'src/renderer/src'),
        '@sanmap/shared': resolve(__dirname, 'packages/shared/src'),
        '@sanmap/gta-assets': resolve(__dirname, 'packages/gta-assets/src'),
        '@sanmap/samp-map': resolve(__dirname, 'packages/samp-map/src')
      }
    },
    plugins: [react()],
    build: {
      rollupOptions: {
        input: {
          index: resolve(__dirname, 'src/renderer/index.html')
        }
      }
    }
  }
});
