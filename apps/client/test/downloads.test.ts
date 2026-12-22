import { expect, it, vi } from 'vitest';

vi.stubGlobal('__MODEL_SIZES__', { 'a.glb': 100, 'b.glb': 300 });
const { downloaded, finishDownload, reportDownload } = await import('../src/three/downloads');

it('adds up what has arrived of the files a match waits for', () => {
  expect(downloaded(['a.glb', 'b.glb'])).toEqual({ bytes: 0, total: 400 });
  reportDownload('b.glb', 150);
  expect(downloaded(['a.glb', 'b.glb'])).toEqual({ bytes: 150, total: 400 });
});

it('counts a file that failed as finished, so the loading screen can end', () => {
  finishDownload('a.glb');
  finishDownload('b.glb');
  expect(downloaded(['a.glb', 'b.glb'])).toEqual({ bytes: 400, total: 400 });
});
