import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Pulse is a fully static SPA (hash routing) so it can be hosted anywhere,
// including as Cloudflare Worker static assets once deployment is approved.
export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    target: 'es2022',
    outDir: 'dist',
    sourcemap: false,
    chunkSizeWarningLimit: 700,
  },
  server: { port: 5173, strictPort: false },
  preview: { port: 4173 },
});
