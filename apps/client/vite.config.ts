import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    // Room requests go to the local Worker started with `npm run dev -w @dicenasty/server`.
    proxy: { '/api': { target: 'http://127.0.0.1:8787', ws: true } },
  },
});
