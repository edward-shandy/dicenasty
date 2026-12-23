/**
 * The paintings on the four corner tiles, under what stands there (corners.ts). They are drawn for the player's seat:
 * x runs to the right of the screen and y toward the player, in board units from the middle of the tile, so the tile
 * is a diamond with its near point at y = 1.02.
 */
type Ctx = CanvasRenderingContext2D;

const TAU = Math.PI * 2;

const rays = (g: Ctx, x: number, y: number, count: number, color: string): void => {
  g.fillStyle = color;
  for (let k = 0; k < count; k++) {
    g.beginPath();
    g.moveTo(x, y);
    g.arc(x, y, 2, (k / count) * TAU, ((k + 0.5) / count) * TAU);
    g.fill();
  }
};

const oval = (g: Ctx, x: number, y: number, rx: number, ry: number, color: string): void => {
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, TAU);
  g.fill();
};

/** The same scatter of dots every time. */
function* scatter(count: number): Generator<[number, number, number]> {
  for (let i = 0; i < count; i++) yield [((i * 0.618034) % 1) * 2 - 1, ((i * 0.754877) % 1) * 2 - 1, (i * 0.569) % 1];
}

function start(g: Ctx): void {
  const glow = g.createRadialGradient(0, -0.25, 0.05, 0, -0.1, 1.15);
  glow.addColorStop(0, '#fff3b0');
  glow.addColorStop(0.35, '#ffd046');
  glow.addColorStop(0.75, '#ff9a2b');
  glow.addColorStop(1, '#ee5a24');
  g.fillStyle = glow;
  g.fillRect(-1.1, -1.1, 2.2, 2.2);
  rays(g, 0, -0.25, 18, 'rgb(255 255 255 / 0.22)');
  // Chevrons along the edge the walk sets off on: toward the first country, up and to the left.
  for (let i = 0; i < 4; i++) {
    g.save();
    g.translate(-0.3 - i * 0.135, 0.52 - i * 0.135);
    g.rotate((-3 * Math.PI) / 4);
    g.fillStyle = `rgb(214 28 52 / ${1 - i * 0.12})`;
    g.strokeStyle = '#fff';
    g.lineWidth = 0.018;
    g.beginPath();
    g.moveTo(-0.045, -0.075);
    g.lineTo(0.02, -0.075);
    g.lineTo(0.085, 0);
    g.lineTo(0.02, 0.075);
    g.lineTo(-0.045, 0.075);
    g.lineTo(0.02, 0);
    g.closePath();
    g.fill();
    g.stroke();
    g.restore();
  }
}

function island(g: Ctx): void {
  const sea = g.createRadialGradient(0, -0.3, 0.3, 0, -0.1, 1.1);
  sea.addColorStop(0, '#9df0e2');
  sea.addColorStop(0.5, '#3fd0d6');
  sea.addColorStop(0.8, '#1aa6c9');
  sea.addColorStop(1, '#0d7fb0');
  g.fillStyle = sea;
  g.fillRect(-1.1, -1.1, 2.2, 2.2);
  // Shallows and foam around the beach, then ripples further out.
  oval(g, 0, -0.3, 0.83, 0.53, 'rgb(255 255 255 / 0.55)');
  oval(g, 0, -0.3, 0.81, 0.505, '#a8f3e4');
  oval(g, 0, -0.3, 0.76, 0.455, 'rgb(255 255 255 / 0.8)');
  oval(g, 0, -0.3, 0.745, 0.44, '#f0d49a');
  g.lineCap = 'round';
  for (const [x, y, r] of scatter(46)) {
    if (Math.hypot(x / 0.88, (y + 0.3) / 0.58) < 1) continue;
    g.strokeStyle = `rgb(255 255 255 / ${0.25 + r * 0.4})`;
    g.lineWidth = 0.014;
    g.beginPath();
    g.arc(x, y + 0.05, 0.06 + r * 0.03, Math.PI * 1.2, Math.PI * 1.8);
    g.stroke();
  }
}

function festival(g: Ctx): void {
  const night = g.createRadialGradient(0, -0.2, 0.1, 0, 0, 1.1);
  night.addColorStop(0, '#ff9ad5');
  night.addColorStop(0.45, '#e0489f');
  night.addColorStop(0.8, '#8a2fa8');
  night.addColorStop(1, '#4b1d83');
  g.fillStyle = night;
  g.fillRect(-1.1, -1.1, 2.2, 2.2);
  rays(g, 0, -0.2, 20, 'rgb(255 255 255 / 0.13)');
  // Paving of the fairground.
  oval(g, 0, -0.32, 0.72, 0.42, 'rgb(255 214 120 / 0.9)');
  oval(g, 0, -0.32, 0.695, 0.4, '#ffe9c4');
  const hues = ['#ffd84a', '#7be0ff', '#ff6f91', '#b8f36a', '#ffffff'];
  let i = 0;
  for (const [x, y, r] of scatter(70)) {
    if (Math.hypot(x / 0.74, (y + 0.32) / 0.44) < 1) continue;
    g.save();
    g.translate(x, y);
    g.rotate(r * 6);
    g.fillStyle = hues[i++ % hues.length];
    g.globalAlpha = 0.85;
    if (i % 3) g.fillRect(-0.018, -0.008, 0.036, 0.016);
    else {
      g.beginPath();
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * TAU;
        const d = k % 2 ? 0.012 : 0.03;
        g.lineTo(Math.cos(a) * d, Math.sin(a) * d);
      }
      g.fill();
    }
    g.restore();
  }
}

function jet(g: Ctx): void {
  const sky = g.createLinearGradient(0, -1, 0, 1);
  sky.addColorStop(0, '#8fd3ff');
  sky.addColorStop(0.5, '#4ba3f0');
  sky.addColorStop(1, '#1d5fc4');
  g.fillStyle = sky;
  g.fillRect(-1.1, -1.1, 2.2, 2.2);
  // Graticule and flight paths, as on an airline's route map.
  g.strokeStyle = 'rgb(255 255 255 / 0.28)';
  g.lineWidth = 0.008;
  for (const r of [0.25, 0.5, 0.75]) {
    g.beginPath();
    g.ellipse(0, 0.62, r * 0.9, 0.45, 0, 0, TAU);
    g.stroke();
  }
  g.strokeStyle = 'rgb(255 255 255 / 0.85)';
  g.lineWidth = 0.014;
  g.setLineDash([0.035, 0.03]);
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(s * 0.62, 0.24);
    g.quadraticCurveTo(s * 0.5, 0.52, s * 0.12, 0.8);
    g.stroke();
  }
  g.setLineDash([]);
  // Apron, then the runway across the tile.
  g.fillStyle = '#c4d0dd';
  g.fillRect(-1.1, -1.1, 2.2, 0.98);
  g.fillStyle = '#b4c2d1';
  for (let x = -1.05; x < 1.1; x += 0.15) g.fillRect(x, -1.1, 0.008, 0.98);
  g.fillStyle = '#fff';
  g.fillRect(-1.1, -0.17, 2.2, 0.26);
  g.fillStyle = '#39435a';
  g.fillRect(-1.1, -0.155, 2.2, 0.23);
  g.fillStyle = '#fff';
  for (let x = -0.62; x < 0.62; x += 0.16) g.fillRect(x, -0.052, 0.085, 0.022);
  for (const s of [-1, 1]) for (let k = 0; k < 4; k++) g.fillRect(s * 0.75 - 0.05, -0.128 + k * 0.05, 0.1, 0.024);
  // Yellow line from the jet's stand.
  g.strokeStyle = '#ffc93a';
  g.lineWidth = 0.016;
  g.beginPath();
  g.moveTo(0.27, -0.3);
  g.quadraticCurveTo(0.1, -0.16, 0.06, -0.04);
  g.stroke();
}

const FACES: Record<string, (g: Ctx) => void> = { start, island, festival, jet };

/** Paints one corner tile: its picture, a gold frame, and a stud in each corner. */
export function drawCorner(ctx: Ctx, W: number, H: number, kind: string): void {
  const side = W / 1.45;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(0, 0, W, H, W * 0.08);
  ctx.clip();
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.rotate(-Math.PI / 4);
  ctx.scale(side, side);
  FACES[kind](ctx);
  ctx.restore();
  // The frame: a raised gold moulding with a thin ivory line inside it.
  const line = (inset: number, width: number, color: string) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = W * width;
    ctx.beginPath();
    ctx.roundRect(W * inset, H * inset, W * (1 - inset * 2), H * (1 - inset * 2), W * Math.max(0.02, 0.08 - inset));
    ctx.stroke();
  };
  line(0.02, 0.045, '#9a6212');
  line(0.022, 0.032, '#f3b92f');
  line(0.017, 0.012, '#ffe9a0');
  line(0.052, 0.008, 'rgb(255 250 235 / 0.9)');
  for (const x of [0.07, 0.93])
    for (const y of [0.07, 0.93]) {
      const stud = ctx.createRadialGradient(W * (x - 0.008), H * (y - 0.01), 0, W * x, H * y, W * 0.03);
      stud.addColorStop(0, '#fff6cc');
      stud.addColorStop(0.5, '#f7bf36');
      stud.addColorStop(1, '#a36a12');
      ctx.fillStyle = stud;
      ctx.beginPath();
      ctx.arc(W * x, H * y, W * 0.028, 0, TAU);
      ctx.fill();
    }
  ctx.restore();
}
