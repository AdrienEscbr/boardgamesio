// The rules of a trick and of a round, as small pure functions: the game, the client and the
// robots' simulations all use these.

import { TWO, countRanks } from './cards.js';

/**
 * Ranks that may be played on `trick` ({ rank, size, exact? }, or null to lead), lowest first.
 * `exact`: only the same rank (option `skipEqual`, see `afterLay`).
 */
export function playableRanks(counts, trick) {
  const out = [];
  const top = trick?.exact ? trick.rank : counts.length - 1;
  for (let r = trick?.rank ?? 0; r <= top; r++) if (counts[r] >= (trick?.size ?? 1)) out.push(r);
  return out;
}

/** Can this hand answer the trick (or lead)? */
export const canAnswer = (hand, trick) => playableRanks(countRanks(hand), trick).length > 0;

/** How many cards of `rank` the trick holds once `size` more are laid on `beat` (see `toBeat`). */
export const sameAfter = (rank, size, beat) => (beat?.rank === rank ? beat.same : 0) + size;

/**
 * Do these cards end the trick at once? 'two' (option `twoCloses`), 'four' (option `fourCloses`:
 * the four cards of a rank gathered in a trick played by one or by two), or null. Four cards
 * laid together do not count: a higher four may still answer.
 */
export function closing(rank, size, beat, opts) {
  if (opts.fourCloses && size <= 2 && sameAfter(rank, size, beat) === 4) return 'four';
  return opts.twoCloses && rank === TWO ? 'two' : null;
}

/**
 * Who plays next, or -1 when the trick is over. Only the players still `live` (holding cards,
 * not passed) may answer, and never the one who laid the last cards.
 * @param {boolean[]} live  by seat
 * @param {number} from     the seat that just acted
 * @param {number} poser    the seat that laid the last cards
 */
export function nextSeat(live, from, poser) {
  const n = live.length;
  for (let i = 1; i <= n; i++) {
    const seat = (from + i) % n;
    if (seat !== poser && live[seat]) return seat;
  }
  return -1;
}

/**
 * Who plays after `from` laid cards: `{ seat, exact, skipped }`, seat -1 when the trick is over.
 * With `same` (the same rank laid as before, option `skipEqual`), the next player may answer
 * only with that rank: holding enough of it (`canMatch(seat)`), they get the turn, limited to it
 * (`exact`); otherwise they lose their turn (`skipped`) and the one after plays freely.
 */
export function afterLay(live, from, same, canMatch) {
  const next = nextSeat(live, from, from);
  if (!same || next < 0) return { seat: next, exact: false, skipped: -1 };
  if (canMatch(next)) return { seat: next, exact: true, skipped: -1 };
  return { seat: nextSeat(live.map((l, i) => l && i !== next), next, from), exact: false, skipped: next };
}

/** The first seat with cards from `seat` (included), clockwise: who leads the next trick. */
export function leaderFrom(hasCards, seat) {
  const n = hasCards.length;
  for (let i = 0; i < n; i++) if (hasCards[(seat + i) % n]) return (seat + i) % n;
  return -1;
}

/**
 * Best to last: those who finished, then the one still holding cards, then those who finished
 * on a two (option `noTwoFinish`); the first at fault is the very last.
 */
export const finalOrder = (finished, rest, faults) => [...finished, ...rest, ...[...faults].reverse()];

/** Cards exchanged before a round, by final position (0 = président): [top, bottom, count]. */
export const exchangesFor = (n) => (n >= 4 ? [[0, n - 1, 2], [1, n - 2, 1]] : [[0, n - 1, 2]]);

/** The title earned by a final position. */
export function roleOf(position, n) {
  if (position === 0) return 'president';
  if (position === n - 1) return 'trou';
  if (n >= 4 && position === 1) return 'vice';
  if (n >= 4 && position === n - 2) return 'viceTrou';
  return 'neutre';
}

/** One point per player beaten. */
export const pointsFor = (position, n) => n - 1 - position;
