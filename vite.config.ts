import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import istanbul from 'vite-plugin-istanbul';
import { compendiumChunks } from './scripts/vite/compendiumChunks.ts';
import { dataIndexes } from './scripts/vite/dataIndexes.ts';

export default defineConfig(() => ({
  base: process.env.BASE_PATH ?? '/',
  plugins: [
    react(),
    tailwindcss(),
    compendiumChunks(),
    dataIndexes(),
    ...(process.env.E2E_COVERAGE
      ? [
          istanbul({
            include: 'src/**/*',
            exclude: ['node_modules', 'src/**/*.{test,spec}.{ts,tsx}'],
            extension: ['.ts', '.tsx'],
            requireEnv: false,
          }),
        ]
      : []),
  ],
  build: {
    chunkSizeWarningLimit: 7000,
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
}));
