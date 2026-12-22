import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { defineConfig } from 'vite';

/** Changes whenever any model does, so browsers can keep models for good and still get new ones. */
function modelsVersion(): string {
  const root = new URL('./public/models/', import.meta.url);
  const hash = createHash('sha256');
  const files = readdirSync(root, { recursive: true, withFileTypes: true }).filter((f) => f.isFile());
  for (const path of files.map((f) => `${f.parentPath}/${f.name}`).sort()) hash.update(readFileSync(path));
  return hash.digest('hex').slice(0, 10);
}

export default defineConfig({
  define: { __MODELS_VERSION__: JSON.stringify(modelsVersion()) },
  server: {
    // Room requests go to the local Worker started with `npm run dev -w @dicenasty/server`.
    proxy: { '/api': { target: 'http://127.0.0.1:8787', ws: true } },
  },
});
