import { readFileSync, readdirSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { THEMES } from '../src/three/theme';

const root = new URL('../public/models/', import.meta.url);
const files = (dir: string): string[] => readdirSync(new URL(`${dir}/`, root)).filter((f) => f.endsWith('.glb'));
const size = (path: string): number => statSync(new URL(path, root)).size;

describe('model downloads', () => {
  it('has every model packed, since .glb files are not compressed on the way out', () => {
    for (const dir of ['commercial', 'suburban', 'wonders', 'world'])
      for (const file of files(dir)) {
        const glb = readFileSync(new URL(`${dir}/${file}`, root));
        const json = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString()) as { extensionsUsed?: string[] };
        expect(json.extensionsUsed, `${dir}/${file} (run tools/pack-glb.mjs)`).toContain('EXT_meshopt_compression');
      }
  });

  it('keeps everything a match downloads under 1.8 MB, whatever the theme', () => {
    const board = ['commercial', 'suburban', 'wonders'].flatMap((d) => files(d).map((f) => size(`${d}/${f}`)));
    const isIsland = (f: string): boolean => THEMES.some((t) => f.startsWith(t));
    const props = files('world').filter((f) => !isIsland(f));
    for (const theme of THEMES) {
      const islands = files('world').filter((f) => f.startsWith(theme));
      const total = [...board, ...[...props, ...islands].map((f) => size(`world/${f}`))].reduce((a, b) => a + b, 0);
      expect(total, theme).toBeLessThan(1.8e6);
    }
  });
});
