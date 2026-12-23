// Cuts the grounds behind the explorers' cards out of the loading pictures: node tools/card-grounds.mjs
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const assets = fileURLToPath(new URL('../apps/client/src/assets/', import.meta.url));
for (const theme of ['nusantara', 'sakura', 'mediterranean', 'alpine', 'volcano']) {
  const { size } = await sharp(`${assets}voyage/${theme}-tall.webp`)
    .extract({ left: 0, top: 170, width: 900, height: 1275 })
    .resize(420, 595)
    .webp({ quality: 72, effort: 6 })
    .toFile(`${assets}cards/bg-${theme}.webp`);
  console.log(theme, `${Math.round(size / 1024)} KB`);
}
