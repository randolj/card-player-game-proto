import { defineConfig } from 'vite';

// Respect a PORT provided by the environment; otherwise let Vite choose.
const port = Number((globalThis as any).process?.env?.PORT) || undefined;

export default defineConfig({
  base: './',
  server: { port },
  build: { target: 'es2022', outDir: 'dist' },
});
