// RepudIO robots. They decide from their own view only: their dice, the dice counts and the
// bids of the round.
//
// Each candidate bid is weighed by the chance that it holds, given the robot's dice and the
// unknown dice of the others (binomial: a face shows on 1 die in 6, or 1 in 3 with wild pacos).
// The robot doubts when the bid in place is less likely than the best raise it could make.
//   easy    reads the odds roughly (noise), underestimates the pacos in the others' cups,
//           never calls calza
//   normal  reads the odds; calls calza when it is clearly the best move
//   hard    also reads the others' bids: a player who bid a face probably holds some

import { FACES, PACO, bidError, countFace, minCount } from './game.js';

const NOISE = { easy: 0.35, normal: 0.06, hard: 0.03 };
// An opening bid should hold at least this often.
const OPEN_BAR = { easy: 0.75, normal: 0.85, hard: 0.85 };

/** P(X >= k) for X ~ Binomial(n, p). */
export function atLeast(n, k, p) {
  if (k <= 0) return 1;
  if (k > n) return 0;
  let term = (1 - p) ** n; // P(X = 0)
  let below = 0;
  for (let i = 0; i < k; i++) {
    below += term;
    term *= ((n - i) / (i + 1)) * (p / (1 - p));
  }
  return Math.max(0, 1 - below);
}

/** P(X = k) for X ~ Binomial(n, p). */
export function exactly(n, k, p) {
  if (k < 0 || k > n) return 0;
  let c = 1;
  for (let i = 0; i < k; i++) c = (c * (n - i)) / (i + 1);
  return c * p ** k * (1 - p) ** (n - k);
}

/**
 * What the robot believes about `face`: the dice it is sure of (its own), how many unknown
 * dice remain and the chance each shows the face. `hints` (hard) adds dice the others likely
 * hold, from their bids; `naive` (easy) underestimates the pacos hidden in the other cups.
 */
function belief(view, face, { hints, naive } = {}) {
  const wild = !view.palifico;
  const mine = countFace([view.dice], face, { wild });
  let unknown = view.totalDice - view.dice.length;
  let known = mine;
  const h = hints?.[face] ?? 0;
  if (h) {
    const take = Math.min(h, unknown);
    known += take;
    unknown -= take;
  }
  const p = wild && face !== PACO ? (naive ? 1 / 4 : 1 / 3) : 1 / 6;
  return { known, unknown, p };
}

const chanceAtLeast = (view, count, face, ctx) => {
  const { known, unknown, p } = belief(view, face, ctx);
  return atLeast(unknown, count - known, p);
};
const chanceExactly = (view, count, face, ctx) => {
  const { known, unknown, p } = belief(view, face, ctx);
  return exactly(unknown, count - known, p);
};

/** Hard: each opponent who bid a face this round is taken to hold half a die of it, per bid. */
function readBids(view) {
  const hints = {};
  for (const b of view.bids) {
    if (b.playerId === view.me) continue;
    hints[b.face] = (hints[b.face] ?? 0) + 0.5;
  }
  for (const f of Object.keys(hints)) hints[f] = Math.min(2, Math.floor(hints[f]));
  return hints;
}

/** The raises worth considering: for each face, its lowest legal count and the one after. */
function candidates(view) {
  const opts = { total: view.totalDice, palifico: view.palifico };
  const out = [];
  for (const face of FACES) {
    const c = minCount(view.bid, face, opts);
    if (c == null) continue;
    for (const count of [c, c + 1]) if (!bidError(view.bid, { count, face }, opts)) out.push({ count, face });
  }
  return out;
}

/** @returns {{ type: string, count?: number, face?: number }} */
export function decide(view, level = 'normal', rng = Math.random) {
  if (view.phase === 'reveal') return { type: 'ready' };
  const noise = NOISE[level] ?? NOISE.normal;
  const jitter = () => (rng() * 2 - 1) * noise;
  const ctx = { hints: level === 'hard' ? readBids(view) : null, naive: level === 'easy' };

  // The best raise: the likeliest, preferring the lowest count among close ones (keeps the
  // next player under pressure) and a face the robot itself holds.
  let best = null;
  for (const b of candidates(view)) {
    const chance = chanceAtLeast(view, b.count, b.face, ctx);
    const own = countFace([view.dice], b.face, { wild: !view.palifico });
    // A small taste for pushing the faces it holds, so its bids carry information it can use.
    const score = chance + own * 0.02 - (b.count - (view.bid?.count ?? 0)) * 0.01 + jitter();
    if (!best || score > best.score) best = { ...b, chance, score };
  }

  if (!view.bid) {
    // Opening: on the face it holds most, as high as the odds comfortably allow.
    const faces = view.palifico ? FACES : FACES.filter((f) => f !== PACO);
    let face = faces[0];
    let held = -1;
    for (const f of faces) {
      const n = countFace([view.dice], f, { wild: !view.palifico }) + rng() * 0.5;
      if (n > held) { held = n; face = f; }
    }
    const bar = OPEN_BAR[level] ?? OPEN_BAR.normal;
    let count = 1;
    while (count < view.totalDice && chanceAtLeast(view, count + 1, face, ctx) >= bar + jitter()) count += 1;
    return { type: 'bid', count, face };
  }

  const holds = chanceAtLeast(view, view.bid.count, view.bid.face, ctx);
  const doubt = 1 - holds + jitter();
  // A calza risks a die to win one back: never with all five, and only when exactness is
  // likely and the alternatives poor.
  if (view.calza && level !== 'easy' && view.dice.length < 5) {
    const exact = chanceExactly(view, view.bid.count, view.bid.face, ctx);
    const bar = level === 'hard' ? 0.42 : 0.48;
    if (exact > bar && exact > (best?.chance ?? 0) - 0.15 && doubt < 0.6) return { type: 'calza' };
  }
  if (!best || doubt > best.score) return { type: 'dudo' };
  return { type: 'bid', count: best.count, face: best.face };
}
