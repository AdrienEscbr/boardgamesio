// PresidIO robots. They only read their own view (see viewFor): their hand, the table, the
// counts, the cards already laid and the cards they exchanged.
//   easy    often picks its moves loosely: breaks its pairs, wastes or hoards its high cards
//   normal  `pick`: keeps its groups together and its high cards for the end
//   hard    deals the unseen cards at random many times, plays the round on with `pick` for
//           everyone, and keeps the move that finishes best on average

import { ACE, LOWEST, TWO, countRanks, createDeck, rankOf, shuffle } from './cards.js';
import { afterLay, closing, leaderFrom, nextSeat, playableRanks, sameAfter } from './rules.js';

/** Random deals tried by the hard robot for each decision. */
const SAMPLES = 120;
/** Standard errors by which a move must beat the usual one: the deals are few, so noisy. */
const CONFIDENCE = 1.5;

/**
 * The normal robot's move, on counts by rank: `{ rank, size }`, or null to pass.
 * @param {number[]} counts  my cards, by rank
 * @param {number} total     how many I hold
 * @param {{ rank: number, size: number, same: number, exact?: boolean } | null} trick  what to beat
 * @param {number} threat    cards held by the opponent closest to the end
 * @param {{ skipEqual?: boolean, twoCloses?: boolean, fourCloses?: boolean, noTwoFinish?: boolean }} opts
 */
export function pick(counts, total, trick, threat, opts) {
  const twos = counts[TWO];
  let groups = 0;
  for (let r = LOWEST; r <= TWO; r++) if (counts[r]) groups += 1;
  // Keeping only twos means finishing on one.
  const dooms = (r, size) => opts.noTwoFinish && twos > 0 && r !== TWO && total - size === twos;

  if (!trick) {
    if (groups === 1) return { rank: playableRanks(counts, null)[0], size: total };
    // Two groups left: the two first, it should hold, then the last group goes.
    if (groups === 2 && twos) return { rank: TWO, size: twos };
    let best = null;
    for (let r = LOWEST; r < TWO; r++) {
      const size = counts[r];
      if (!size || dooms(r, size)) continue;
      // The lowest first; when someone is about to go out, more cards than they hold, or high.
      let score = size * 0.5 - r;
      if (threat <= 2) score = size > threat ? 100 - r : r;
      if (!best || score > best.score) best = { rank: r, size, score };
    }
    return best ? { rank: best.rank, size: best.size } : { rank: TWO, size: twos };
  }

  const { rank, size } = trick;
  const late = total - size <= 4 || threat <= 2;
  let best = null;
  for (let r = rank; r <= (trick.exact ? rank : TWO); r++) {
    if (counts[r] < size || dooms(r, size)) continue;
    if (total === size) return r === TWO && opts.noTwoFinish ? null : { rank: r, size };
    let cost = r - rank * 0.5;
    if (counts[r] > size) cost += r >= ACE ? 1 : late ? 3 : 8; // breaks a group
    if (r === TWO) cost += late || groups <= 3 ? 0 : 9;
    else if (r === ACE) cost += late || rank >= 11 ? 0 : 3;
    if (closing(r, size, trick, opts) === 'four') cost -= 7; // takes the lead for sure
    else if (r === rank && opts.skipEqual) cost -= 2;
    if (!best || cost < best.cost) best = { rank: r, cost };
  }
  return best && (late || best.cost <= 14) ? { rank: best.rank, size } : null;
}

// --- Simulation, for the hard robot -----------------------------------------------------

/** Applies a move ({ rank, size }, or null to pass); my final position once it is settled. */
function apply(s, move, me, opts) {
  const n = s.counts.length;
  const seat = s.turn;
  let same = false;
  let closes = false;
  if (move) {
    s.counts[seat][move.rank] -= move.size;
    s.left[seat] -= move.size;
    closes = closing(move.rank, move.size, s.trick, opts) !== null;
    same = opts.skipEqual && s.trick?.rank === move.rank;
    s.trick = { rank: move.rank, size: move.size, same: sameAfter(move.rank, move.size, s.trick) };
    s.poser = seat;
    if (!s.left[seat]) {
      const fault = opts.noTwoFinish && move.rank === TWO;
      if (seat === me) return fault ? n - 1 - s.faults : s.finished;
      if (fault) s.faults += 1;
      else s.finished += 1;
      if (s.finished + s.faults >= n - 1) return s.finished; // only I still hold cards
    }
  } else if (s.trick.exact) {
    s.trick = { ...s.trick, exact: false }; // loses this turn only
  } else {
    s.passed[seat] = true;
  }
  const live = s.left.map((l, i) => l > 0 && !s.passed[i]);
  let next;
  if (closes) next = -1;
  else if (move) {
    const after = afterLay(live, seat, same, (x) => s.counts[x][move.rank] >= move.size);
    next = after.seat;
    if (after.exact) s.trick.exact = true;
  } else next = nextSeat(live, seat, s.poser);
  if (next >= 0) {
    s.turn = next;
  } else {
    s.turn = leaderFrom(s.left.map((l) => l > 0), s.poser);
    s.trick = null;
    s.passed.fill(false);
  }
  return null;
}

/** Plays the round on until my final position is known, everyone following `pick`. */
function rollout(s, me, opts) {
  for (;;) {
    const seat = s.turn;
    let threat = 99;
    s.left.forEach((l, i) => { if (i !== seat && l && l < threat) threat = l; });
    const end = apply(s, pick(s.counts[seat], s.left[seat], s.trick, threat, opts), me, opts);
    if (end !== null) return end;
  }
}

/** The unseen cards dealt at random to the others, those I know of going to their holder. */
function dealUnseen(view, rng) {
  const seen = new Set([...view.hand, ...view.played]);
  const hands = view.players.map((p) => (p.id === view.me ? [...view.hand] : []));
  for (const x of view.exchange) {
    const toOther = x.from === view.me ? x.given : x.to === view.me ? x.received : [];
    const holder = view.players.findIndex((p) => p.id === (x.from === view.me ? x.to : x.from));
    for (const c of toOther) if (!seen.has(c)) { hands[holder].push(c); seen.add(c); }
  }
  const unseen = shuffle(createDeck().filter((c) => !seen.has(c)), rng);
  view.players.forEach((p, i) => { while (hands[i].length < p.count) hands[i].push(unseen.pop()); });
  return hands.map(countRanks);
}

/** The move with the best average final position; the first one unless another is clearly better. */
function search(view, moves, rng) {
  const me = view.mySeat;
  // Gain over the first move on the same deal: sum, and sum of squares.
  const gain = moves.map(() => 0);
  const square = moves.map(() => 0);
  for (let k = 0; k < SAMPLES; k++) {
    const counts = dealUnseen(view, rng);
    let usual = 0;
    moves.forEach((move, i) => {
      const s = {
        counts: counts.map((c) => [...c]),
        left: view.players.map((p) => p.count),
        passed: view.players.map((p) => p.passed),
        trick: view.toBeat,
        poser: view.players.findIndex((p) => p.id === view.trick.at(-1)?.playerId),
        turn: me,
        finished: view.finished.length,
        faults: view.faults.length,
      };
      const position = apply(s, move, me, view) ?? rollout(s, me, view);
      if (i === 0) usual = position;
      gain[i] += usual - position;
      square[i] += (usual - position) ** 2;
    });
  }
  let best = 0;
  for (let i = 1; i < moves.length; i++) {
    const error = Math.sqrt(Math.max(0, square[i] - gain[i] ** 2 / SAMPLES));
    if (gain[i] > gain[best] && gain[i] > CONFIDENCE * error) best = i;
  }
  return moves[best];
}

// --- Decision ---------------------------------------------------------------------------

/** The cards given back: the lowest, alone rather than taken from a group. */
function chooseGift(view, level, rng) {
  const { count } = view.exchange.find((x) => x.from === view.me);
  const hand = [...view.hand];
  const given = [];
  while (given.length < count) {
    const counts = countRanks(hand);
    const costs = hand.map((c) => rankOf(c) + (level === 'easy' ? rng() * 4 : (counts[rankOf(c)] - 1) * 2.5));
    given.push(...hand.splice(costs.indexOf(Math.min(...costs)), 1));
  }
  return given;
}

/** The action a robot takes, from its view. */
export function decide(view, level = 'normal', rng = Math.random) {
  if (view.phase === 'reveal') return { type: 'ready' };
  if (view.phase === 'exchange') return { type: 'give', cards: chooseGift(view, level, rng) };

  const counts = countRanks(view.hand);
  const trick = view.toBeat;
  const ranks = playableRanks(counts, trick);
  if (!ranks.length) return { type: 'pass' };
  const lay = (move) => (move
    ? { type: 'play', cards: view.hand.filter((c) => rankOf(c) === move.rank).slice(0, move.size) }
    : { type: 'pass' });

  if (level === 'easy' && rng() < 0.45) {
    if (trick && rng() < 0.3) return { type: 'pass' };
    const rank = ranks[Math.floor(rng() * Math.min(3, ranks.length))];
    return lay({ rank, size: trick?.size ?? 1 + Math.floor(rng() * counts[rank]) });
  }
  const threat = Math.min(...view.players.filter((p) => p.id !== view.me && p.count).map((p) => p.count));
  const usual = pick(counts, view.hand.length, trick, threat, view);
  if (level !== 'hard') return lay(usual);

  // The usual move comes first: it wins ties.
  const moves = [usual];
  const add = (m) => { if (!moves.some((x) => x?.rank === m?.rank && x?.size === m?.size)) moves.push(m); };
  if (trick) add(null);
  for (const rank of ranks) {
    add({ rank, size: trick?.size ?? counts[rank] });
    if (!trick) add({ rank, size: 1 });
  }
  return lay(moves.length > 1 ? search(view, moves, rng) : usual);
}
