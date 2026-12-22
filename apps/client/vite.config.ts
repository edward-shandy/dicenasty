import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

/** The version changes whenever any model does, so browsers can keep models for good and still get new ones. */
const hash = createHash('sha256');
/** Bytes per model, for the progress on the loading screen. */
const sizes: Record<string, number> = {};
const root = fileURLToPath(new URL('./public/models/', import.meta.url));
for (const path of readdirSync(root, { recursive: true, encoding: 'utf8' }).sort()) {
  if (!statSync(root + path).isFile()) continue;
  const file = readFileSync(root + path);
  hash.update(file);
  if (path.endsWith('.glb')) sizes[path.replaceAll('\\', '/')] = file.length;
}

export default defineConfig({
  define: { __MODELS_VERSION__: JSON.stringify(hash.digest('hex').slice(0, 10)), __MODEL_SIZES__: JSON.stringify(sizes) },
  server: {
    // Room requests go to the local Worker started with `npm run dev -w @dicenasty/server`.
    proxy: { '/api': { target: 'http://127.0.0.1:8787', ws: true } },
  },
});
