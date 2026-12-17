// PresidIO drawings, on canvas: the cards (the same art is a texture on the 3D table and an
// image in the hand) and the surfaces of the palace.

import * as THREE from 'three';
import { rankOf, suitOf } from '../engine/cards.js';
import { FONT } from './fonts.js';
import { TITLES, WAX } from './titles.js';

export const GOLD = '#d8b25a';
export const NIGHT = '#15234a';
export const RANK_INDEX = { 11: 'V', 12: 'D', 13: 'R', 14: 'A', 15: '2' };
export const indexOf = (rank) => RANK_INDEX[rank] ?? String(rank);

const INK = { S: '#18223f', C: '#18223f', H: '#a3202f', D: '#a3202f' };
// Suit symbols, centred on 0,0, about 100 units tall.
const SUIT = {
  H: 'M0 40 C-10 28 -50 6 -50 -22 C-50 -42 -34 -52 -20 -52 C-10 -52 -3 -46 0 -38 C3 -46 10 -52 20 -52 C34 -52 50 -42 50 -22 C50 6 10 28 0 40 Z',
  D: 'M0 -54 C10 -34 26 -14 42 0 C26 14 10 34 0 54 C-10 34 -26 14 -42 0 C-26 -14 -10 -34 0 -54 Z',
  S: 'M0 -54 C10 -36 50 -18 50 8 C50 26 36 34 22 34 C14 34 7 30 3 24 C5 36 10 44 18 50 L-18 50 C-10 44 -5 36 -3 24 C-7 30 -14 34 -22 34 C-36 34 -50 26 -50 8 C-50 -18 -10 -36 0 -54 Z',
  C: 'M0 -52 C16 -52 26 -40 26 -27 C26 -20 23 -14 19 -10 C24 -13 30 -14 34 -13 C46 -11 54 -1 54 11 C54 25 43 35 29 35 C18 35 9 28 5 20 C6 32 11 42 19 50 L-19 50 C-11 42 -6 32 -5 20 C-9 28 -18 35 -29 35 C-43 35 -54 25 -54 11 C-54 -1 -46 -11 -34 -13 C-30 -14 -24 -13 -19 -10 C-23 -14 -26 -20 -26 -27 C-26 -40 -16 -52 0 -52 Z',
};
const CROWN = 'M-50 30 L-56 -22 L-28 2 L0 -40 L28 2 L56 -22 L50 30 Z';

// ---------------------------------------------------------------------------------------
// Cards, 240 × 336
// ---------------------------------------------------------------------------------------

export const CARD_W = 240;
export const CARD_H = 336;
const L = 0.2; const M = 0.5; const R = 0.8;
const PIPS = {
  3: [[M, 0], [M, 0.5], [M, 1]],
  4: [[L, 0], [R, 0], [L, 1], [R, 1]],
  5: [[L, 0], [R, 0], [M, 0.5], [L, 1], [R, 1]],
  6: [[L, 0], [R, 0], [L, 0.5], [R, 0.5], [L, 1], [R, 1]],
  7: [[L, 0], [R, 0], [M, 0.25], [L, 0.5], [R, 0.5], [L, 1], [R, 1]],
  8: [[L, 0], [R, 0], [M, 0.25], [L, 0.5], [R, 0.5], [M, 0.75], [L, 1], [R, 1]],
  9: [[L, 0], [R, 0], [L, 0.33], [R, 0.33], [M, 0.5], [L, 0.67], [R, 0.67], [L, 1], [R, 1]],
  10: [[L, 0], [R, 0], [M, 0.17], [L, 0.33], [R, 0.33], [L, 0.67], [R, 0.67], [M, 0.83], [L, 1], [R, 1]],
};

function shape(g, d, x, y, scale, fill, turn = 0) {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.scale(scale, scale);
  g.fillStyle = fill;
  g.fill(new Path2D(d));
  g.restore();
}

function goldFill(g, x0, y0, x1, y1) {
  const grad = g.createLinearGradient(x0, y0, x1, y1);
  grad.addColorStop(0, '#f6dfa0');
  grad.addColorStop(0.5, GOLD);
  grad.addColorStop(1, '#94712c');
  return grad;
}

/** Two laurel branches round a centre, open at the top. */
export function laurel(g, x, y, r, fill, leaves = 9) {
  g.save();
  g.translate(x, y);
  g.fillStyle = fill;
  g.strokeStyle = fill;
  g.lineWidth = r * 0.03;
  g.beginPath();
  g.arc(0, 0, r, Math.PI * 0.5 - 2.35, Math.PI * 0.5 + 2.35);
  g.stroke();
  for (const side of [-1, 1]) {
    for (let i = 0; i < leaves; i++) {
      const a = Math.PI / 2 + side * (0.14 + (i / (leaves - 1)) * 2.2);
      for (const out of [-1, 1]) {
        g.save();
        g.translate(Math.cos(a) * r, Math.sin(a) * r);
        g.rotate(a + side * Math.PI * 0.5 + side * out * -0.55);
        const len = r * (0.3 - i * 0.008);
        g.beginPath();
        g.moveTo(0, 0);
        g.quadraticCurveTo(len * 0.5, -len * 0.3, len, 0);
        g.quadraticCurveTo(len * 0.5, len * 0.3, 0, 0);
        g.fill();
        g.restore();
      }
    }
  }
  g.restore();
}

function text(g, s, x, y, size, fill) {
  g.font = `${size}px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.fillStyle = fill;
  g.fillText(s, x, y);
}

function corners(g, rank, suit, color) {
  for (const turned of [false, true]) {
    g.save();
    if (turned) { g.translate(CARD_W, CARD_H); g.rotate(Math.PI); }
    if (rank === 10) {
      // Two digits: tightened, so the index keeps its size.
      g.save();
      g.translate(40, 72);
      g.scale(0.78, 1);
      text(g, '10', 0, 0, 72, color);
      g.restore();
    } else {
      text(g, indexOf(rank), 38, 72, 76, color);
    }
    shape(g, SUIT[suit], 38, 104, 0.4, color);
    g.restore();
  }
}

/** A medallion panel for the courts and the two. */
function panel(g, fill, stroke) {
  g.beginPath();
  g.roundRect(74, 34, 92, 268, 46);
  g.fillStyle = fill;
  g.fill();
  g.lineWidth = 3;
  g.strokeStyle = stroke;
  g.stroke();
  g.beginPath();
  g.roundRect(81, 41, 78, 254, 39);
  g.lineWidth = 1.2;
  g.stroke();
}

function drawFace(g, id) {
  const rank = rankOf(id);
  const suit = suitOf(id);
  const color = INK[suit];
  const bg = g.createLinearGradient(0, 0, CARD_W, CARD_H);
  bg.addColorStop(0, '#fffdf6');
  bg.addColorStop(1, '#f1e8d2');
  g.fillStyle = bg;
  g.fillRect(0, 0, CARD_W, CARD_H);
  const cx = CARD_W / 2;
  const cy = CARD_H / 2;

  if (rank === 15) {
    // The strongest card of the game wears the colours of the palace.
    panel(g, NIGHT, GOLD);
    laurel(g, cx, cy + 6, 30, goldFill(g, 90, 130, 150, 210), 7);
    text(g, '2', cx, cy + 22, 46, goldFill(g, 100, 130, 140, 200));
    shape(g, CROWN, cx, 92, 0.42, goldFill(g, 90, 70, 150, 110));
    shape(g, SUIT[suit], cx, CARD_H - 88, 0.42, '#f6efdc');
  } else if (rank === 14) {
    laurel(g, cx, cy, 66, goldFill(g, 40, 90, 200, 250), 10);
    shape(g, SUIT[suit], cx, cy + 2, 0.82, color);
  } else if (rank >= 11) {
    panel(g, suit === 'H' || suit === 'D' ? '#7c1a27' : '#1f3163', GOLD);
    const gold = goldFill(g, 80, 110, 160, 220);
    text(g, indexOf(rank), cx, cy + 30, 88, gold);
    if (rank === 13) shape(g, CROWN, cx, 82, 0.5, gold);
    if (rank === 12) { for (const dx of [-22, 0, 22]) { g.fillStyle = gold; g.beginPath(); g.arc(cx + dx, 84 - (dx ? 0 : 8), dx ? 6 : 9, 0, 7); g.fill(); } g.fillRect(cx - 30, 94, 60, 5); }
    if (rank === 11) { g.fillStyle = gold; g.beginPath(); g.moveTo(cx - 22, 96); g.quadraticCurveTo(cx - 4, 60, cx + 26, 62); g.quadraticCurveTo(cx + 10, 82, cx - 22, 96); g.fill(); }
    shape(g, SUIT[suit], cx, CARD_H - 82, 0.46, '#f6efdc');
  } else {
    for (const [fx, fy] of PIPS[rank]) shape(g, SUIT[suit], 79 + fx * 92, 62 + fy * 212, rank > 8 ? 0.35 : 0.4, color, fy > 0.55 ? Math.PI : 0);
  }
  corners(g, rank, suit, color);
  g.strokeStyle = 'rgba(148,113,44,.55)';
  g.lineWidth = 2;
  g.beginPath();
  g.roundRect(7, 7, CARD_W - 14, CARD_H - 14, 13);
  g.stroke();
}

function drawBack(g) {
  g.fillStyle = NIGHT;
  g.fillRect(0, 0, CARD_W, CARD_H);
  g.strokeStyle = 'rgba(216,178,90,.42)';
  g.lineWidth = 1.6;
  g.save();
  g.beginPath();
  g.roundRect(20, 20, CARD_W - 40, CARD_H - 40, 10);
  g.clip();
  for (let i = -CARD_H; i < CARD_W + CARD_H; i += 24) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i + CARD_H, CARD_H); g.stroke();
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i - CARD_H, CARD_H); g.stroke();
  }
  g.restore();
  const gold = goldFill(g, 0, 0, CARD_W, CARD_H);
  g.strokeStyle = gold;
  g.lineWidth = 8;
  g.beginPath(); g.roundRect(13, 13, CARD_W - 26, CARD_H - 26, 13); g.stroke();
  g.fillStyle = NIGHT;
  g.beginPath(); g.arc(CARD_W / 2, CARD_H / 2, 66, 0, 7); g.fill();
  g.lineWidth = 4;
  g.stroke();
  laurel(g, CARD_W / 2, CARD_H / 2, 44, gold, 8);
  text(g, 'P', CARD_W / 2 + 1, CARD_H / 2 + 18, 54, gold);
}

function cardCanvas(id) {
  const c = document.createElement('canvas');
  c.width = CARD_W;
  c.height = CARD_H;
  const g = c.getContext('2d');
  if (id === 'back') drawBack(g);
  else drawFace(g, id);
  return c;
}

const memo = (make) => { const cache = new Map(); return (id) => { if (!cache.has(id)) cache.set(id, make(id)); return cache.get(id); }; };

/** A card as an image source, for the hand. */
export const cardImage = memo((id) => cardCanvas(id).toDataURL());
/** A card as a texture, for the table. */
export const cardTexture = memo((id) => asTexture(cardCanvas(id)));

// ---------------------------------------------------------------------------------------
// Surfaces
// ---------------------------------------------------------------------------------------

function asTexture(canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function paint(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  return asTexture(c);
}

function grain(g, w, h, amount) {
  const img = g.getImageData(0, 0, w, h);
  let seed = 7;
  for (let i = 0; i < img.data.length; i += 4) {
    seed = (seed * 16807) % 2147483647;
    const n = ((seed % 21) - 10) * amount;
    img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n;
  }
  g.putImageData(img, 0, 0);
}

/** The top of the table: midnight velvet, a gilt border, the laurel of the palace. */
export const velvetTexture = () => paint(1024, 1024, (g, s) => {
  // The cap of a cylinder shows its texture a quarter turn round.
  g.translate(s / 2, s / 2); g.rotate(-Math.PI / 2); g.translate(-s / 2, -s / 2);
  const c = s / 2;
  const grad = g.createRadialGradient(c, c, s * 0.05, c, c, s * 0.5);
  grad.addColorStop(0, '#2a4587');
  grad.addColorStop(0.65, '#1c3066');
  grad.addColorStop(1, '#101c40');
  g.fillStyle = grad;
  g.fillRect(0, 0, s, s);
  grain(g, s, s, 0.8);
  g.strokeStyle = 'rgba(226,190,104,.85)';
  g.lineWidth = 6;
  g.beginPath(); g.arc(c, c, s * 0.455, 0, 7); g.stroke();
  g.lineWidth = 2;
  g.beginPath(); g.arc(c, c, s * 0.438, 0, 7); g.stroke();
  // Greek key between the two lines and the inner circle.
  g.strokeStyle = 'rgba(226,190,104,.4)';
  g.lineWidth = 3;
  const n = 64;
  for (let k = 0; k < n; k++) {
    g.save();
    g.translate(c, c);
    g.rotate((k / n) * Math.PI * 2);
    const y = -s * 0.415;
    g.beginPath();
    g.moveTo(-16, y + 10); g.lineTo(-16, y - 10); g.lineTo(8, y - 10); g.lineTo(8, y + 3); g.lineTo(-5, y + 3); g.lineTo(-5, y - 2);
    g.stroke();
    g.restore();
  }
  laurel(g, c, c, s * 0.16, 'rgba(226,190,104,.34)', 12);
});

/** Versailles parquet: squares of woven planks. */
export const parquetTexture = () => {
  const t = paint(512, 512, (g, s) => {
    g.fillStyle = '#4a2c17';
    g.fillRect(0, 0, s, s);
    const plank = s / 8;
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const across = (Math.floor(x / 2) + Math.floor(y / 2)) % 2 === 0;
        g.fillStyle = `hsl(25 ${46 + ((x * 7 + y * 3) % 5) * 2}% ${20 + ((x * 5 + y * 11) % 7)}%)`;
        if (across) g.fillRect(x * plank + 1, y * plank + 1, plank - 2, plank - 2);
        else g.fillRect(x * plank + 1, y * plank + 1, plank - 2, plank - 2);
        g.strokeStyle = 'rgba(20,10,4,.35)';
        g.lineWidth = 1;
        for (let k = 1; k < 4; k++) {
          g.beginPath();
          if (across) { g.moveTo(x * plank, (y + k / 4) * plank); g.lineTo((x + 1) * plank, (y + k / 4) * plank); } else { g.moveTo((x + k / 4) * plank, y * plank); g.lineTo((x + k / 4) * plank, (y + 1) * plank); }
          g.stroke();
        }
      }
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(10, 10);
  return t;
};

/** One bay of the rotunda: gilt panelling, then a tall window with its velvet drapes. */
export const wallTexture = () => {
  const t = paint(1024, 1024, (g, w, h) => {
    const base = g.createLinearGradient(0, 0, 0, h);
    base.addColorStop(0, '#d9d0b8');
    base.addColorStop(1, '#b9ad90');
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    const molding = (x, y, ww, hh, r = 6) => {
      g.strokeStyle = 'rgba(80,60,24,.35)'; g.lineWidth = 9;
      g.beginPath(); g.roundRect(x + 3, y + 4, ww, hh, r); g.stroke();
      g.strokeStyle = goldFill(g, x, y, x + ww, y + hh); g.lineWidth = 7;
      g.beginPath(); g.roundRect(x, y, ww, hh, r); g.stroke();
    };
    // Panelling on the left half.
    molding(60, 70, 390, 560, 14);
    molding(90, 100, 330, 500, 10);
    laurel(g, 255, 340, 70, goldFill(g, 180, 270, 330, 410), 11);
    molding(60, 730, 390, 200);
    // The window: a blue dusk behind thin glazing bars.
    const sky = g.createLinearGradient(0, 40, 0, 680);
    sky.addColorStop(0, '#16224d');
    sky.addColorStop(0.7, '#4c5f9c');
    sky.addColorStop(1, '#c8936a');
    g.fillStyle = sky;
    g.fillRect(590, 40, 350, 640);
    g.strokeStyle = '#e4dcc6'; g.lineWidth = 9;
    for (const x of [707, 823]) { g.beginPath(); g.moveTo(x, 40); g.lineTo(x, 680); g.stroke(); }
    for (const y of [200, 360, 520]) { g.beginPath(); g.moveTo(590, y); g.lineTo(940, y); g.stroke(); }
    molding(585, 36, 360, 648);
    // Drapes, gathered by a gold cord.
    for (const side of [-1, 1]) {
      const edge = side < 0 ? 540 : 990;
      g.beginPath();
      g.moveTo(edge, 0);
      g.lineTo(edge - side * 215, 0);
      g.quadraticCurveTo(edge - side * 190, 330, edge - side * 60, 480);
      g.quadraticCurveTo(edge - side * 110, 700, edge - side * 120, 960);
      g.lineTo(edge, 960);
      g.closePath();
      const cloth = g.createLinearGradient(edge, 0, edge - side * 200, 0);
      for (let k = 0; k <= 8; k++) cloth.addColorStop(k / 8, k % 2 ? '#16265a' : '#2d4692');
      g.fillStyle = cloth;
      g.fill();
      g.fillStyle = goldFill(g, 0, 470, 0, 495);
      g.fillRect(Math.min(edge, edge - side * 66), 470, 66, 18);
    }
    // Skirting and rail.
    g.fillStyle = goldFill(g, 0, 690, 0, 706); g.fillRect(0, 692, 560, 10);
    g.fillStyle = '#8f8468'; g.fillRect(0, 960, w, 64);
    g.fillStyle = goldFill(g, 0, 955, 0, 968); g.fillRect(0, 956, w, 8);
  });
  t.wrapS = THREE.RepeatWrapping;
  return t;
};

/** A wax seal, ready to be stamped. */
export const sealTexture = memo((role) => paint(256, 256, (g, s) => {
  const t = TITLES[role];
  g.translate(s / 2, s / 2);
  g.scale(s / 30, s / 30);
  g.fillStyle = t.wax;
  g.fill(new Path2D(WAX));
  // Relief: lit from the top left, a pressed rim.
  const shade = g.createRadialGradient(-4, -5, 1, 0, 0, 14);
  shade.addColorStop(0, 'rgba(255,255,255,.42)');
  shade.addColorStop(0.5, 'rgba(255,255,255,0)');
  shade.addColorStop(1, 'rgba(0,0,0,.38)');
  g.fillStyle = shade;
  g.fill(new Path2D(WAX));
  g.lineWidth = 1;
  g.strokeStyle = 'rgba(0,0,0,.35)';
  g.beginPath(); g.arc(0, 0, 9.6, 0, 7); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,.28)';
  g.beginPath(); g.arc(0.5, 0.5, 10.1, 0, 7); g.stroke();
  g.scale(0.85, 0.85);
  g.fillStyle = t.glyph;
  g.fill(new Path2D(t.path), 'evenodd');
}));

/** The decree that names me. The lower the title, the poorer the sheet. */
export const decreeTexture = (role, round) => paint(640, 794, (g, w, h) => {
  const t = TITLES[role];
  const poor = role === 'trou' ? 2 : role === 'viceTrou' ? 1 : 0;
  if (poor === 2) {
    // Torn from something else.
    g.beginPath();
    g.moveTo(0, 0); g.lineTo(w, 0);
    for (let y = 0; y <= h; y += 26) g.lineTo(w - 5 - ((y * 7) % 17), y);
    for (let x = w; x >= 0; x -= 22) g.lineTo(x, h - 8 - ((x * 13) % 37));
    for (let y = h; y >= 0; y -= 24) g.lineTo(4 + ((y * 5) % 15), y);
    g.closePath();
    g.clip();
  }
  const bg = g.createLinearGradient(0, 0, w, h);
  const tones = [['#fffaea', '#f0e2bd'], ['#f3e6c6', '#dcc594'], ['#e0cb9b', '#bf9f68']][poor];
  bg.addColorStop(0, tones[0]);
  bg.addColorStop(1, tones[1]);
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  if (poor === 2) {
    // The ring of a glass, and creases.
    g.strokeStyle = 'rgba(110,64,20,.3)'; g.lineWidth = 11;
    g.beginPath(); g.arc(520, 150, 74, 0.4, 6.1); g.stroke();
    g.strokeStyle = 'rgba(70,45,15,.22)'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(0, 290); g.lineTo(w, 262); g.moveTo(250, 0); g.lineTo(284, h); g.stroke();
  } else {
    g.strokeStyle = poor ? 'rgba(120,84,40,.6)' : goldFill(g, 0, 0, w, h);
    g.lineWidth = 7;
    g.strokeRect(30, 36, w - 60, h - 72);
    if (!poor) { g.lineWidth = 2; g.strokeRect(44, 50, w - 88, h - 100); }
  }
  const ink = poor === 2 ? '#4a2c14' : '#1c2750';
  if (!poor) shape(g, t.path, w / 2, 118, 5, goldFill(g, 260, 80, 380, 160));
  g.textAlign = 'center';
  g.fillStyle = ink;
  g.font = `34px ${FONT}`;
  g.fillText(`Décret de la manche ${round}`, w / 2, 214);
  g.font = `44px ${FONT}`;
  g.fillText('Vous voici', w / 2, 296);
  let size = 132;
  do { size -= 4; g.font = `${size}px ${FONT}`; } while (g.measureText(t.name).width > w - 120);
  g.fillStyle = role === 'president' ? '#8a6114' : poor === 2 ? '#7a1a26' : ink;
  g.fillText(t.name, w / 2, 392);
  g.fillStyle = ink;
  g.font = `36px ${FONT}`;
  g.fillText(t.line, w / 2, 462);
  if (role === 'president' || role === 'vice') laurel(g, w / 2, h - 160, 112, goldFill(g, 200, 560, 440, 760), 11);
});

export const glowTexture = () => paint(128, 128, (g, s) => {
  const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  grad.addColorStop(0, 'rgba(255,220,140,1)');
  grad.addColorStop(0.45, 'rgba(255,200,100,.5)');
  grad.addColorStop(1, 'rgba(255,180,80,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, s, s);
});
