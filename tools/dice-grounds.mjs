// Cuts the grounds of the dice cards out of the paintings behind the dice: node tools/dice-grounds.mjs
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const scenes = fileURLToPath(new URL('../apps/client/src/assets/scenes/', import.meta.url));
for (const die of ['ivory', 'jade', 'ice', 'lava', 'sakura', 'genesis', 'star']) {
  // Around the rings on the water the die stands over; the frame of the card is 2 by 3.
  const { size } = await sharp(`${scenes}${die}.webp`)
    .extract({ left: 850, top: 0, width: 560, height: 840 })
    .resize(480, 720)
    .webp({ quality: 76, effort: 6 })
    .toFile(`${scenes}${die}-tile.webp`);
  console.log(die, `${Math.round(size / 1024)} KB`);
}
