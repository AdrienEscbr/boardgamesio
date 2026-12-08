// CriminelIO robots. They only read their own view (see viewFor): their hand, the public cards,
// the board, every hypothesis with who passed and who refuted, and the cards shown to them.
//
// What each level deduces (`knowledge`):
//   easy    a card is out of the file once seen (in hand, public, or shown to me); who passed
//           on my own hypotheses holds none of their cards
//   normal  + the same for everyone's hypotheses; a category with a single possible card has
//           it in the file
//   hard    + who refuted holds at least one of its cards; hand sizes; the file holds exactly
//           one card of each category (propagated until nothing changes)
// A robot accuses only once it is sure, so robots never lose by a wrong accusation.

import { CATEGORIES, ROOMS, SUSPECTS, WEAPONS } from './cards.js';
import { CORE, distance } from './board.js';

const FILE = 'file';
const LEVELS = {
  easy: { passes: 'mine', deep: false, wander: 0.15 },
  normal: { passes: 'all', deep: false, wander: 0 },
  hard: { passes: 'all', deep: true, wander: 0 },
};

const pickOne = (list, rng) => list[Math.floor(rng() * list.length)];

/**
 * For every card, the set of its possible holders (player ids, or 'file'); a public card has
 * none. Returns `{ owners: { card: Set }, file: { suspect: [...], weapon: [...], room: [...] } }`.
 */
export function knowledge(view, level = 'normal') {
  const t = LEVELS[level] ?? LEVELS.normal;
  const others = view.players.filter((p) => p.id !== view.me).map((p) => p.id);
  const owners = {};
  for (const card of [...SUSPECTS, ...WEAPONS, ...ROOMS]) {
    if (view.hand.includes(card)) owners[card] = new Set([view.me]);
    else if (view.publicCards.includes(card)) owners[card] = new Set();
    else owners[card] = new Set([...others, FILE]);
  }
  const assign = (card, holder) => {
    const set = owners[card];
    if (set.size === 1 && set.has(holder)) return false;
    owners[card] = new Set([holder]);
    return true;
  };
  for (const s of view.suggestions) {
    if (s.card && s.by === view.me) assign(s.card, s.refuter);
    if (t.passes === 'all' || s.by === view.me) {
      for (const id of s.passes) for (const c of [s.suspect, s.weapon, s.room]) owners[c].delete(id);
    }
  }
  if (t.passes === 'all') {
    for (let changed = true; changed;) {
      changed = false;
      for (const cards of Object.values(CATEGORIES)) {
        const inFile = cards.filter((c) => owners[c].has(FILE));
        if (inFile.length === 1) changed = assign(inFile[0], FILE) || changed;
        const sure = cards.find((c) => owners[c].size === 1 && owners[c].has(FILE));
        if (sure) for (const c of cards) if (c !== sure && owners[c].delete(FILE)) changed = true;
      }
      if (!t.deep) continue;
      for (const p of view.players) {
        if (p.id === view.me) continue;
        const all = Object.keys(owners);
        const known = all.filter((c) => owners[c].size === 1 && owners[c].has(p.id));
        const possible = all.filter((c) => owners[c].has(p.id));
        if (known.length >= p.count) {
          for (const c of possible) if (!known.includes(c) && owners[c].delete(p.id)) changed = true;
        } else if (possible.length === p.count) {
          for (const c of possible) changed = assign(c, p.id) || changed;
        }
      }
      for (const s of view.suggestions) {
        if (!s.refuter || s.refuter === view.me || s.card) continue;
        const could = [s.suspect, s.weapon, s.room].filter((c) => owners[c].has(s.refuter));
        if (could.length === 1) changed = assign(could[0], s.refuter) || changed;
      }
    }
  }
  const file = Object.fromEntries(Object.entries(CATEGORIES).map(([k, cards]) => [k, cards.filter((c) => owners[c].has(FILE))]));
  return { owners, file };
}

/** The solution, once each category has a single possible card; otherwise null. */
export function solved(know) {
  const { suspect, weapon, room } = know.file;
  return suspect.length === 1 && weapon.length === 1 && room.length === 1
    ? { suspect: suspect[0], weapon: weapon[0], room: room[0] }
    : null;
}

/** The action a robot takes, from its view. */
export function decide(view, level = 'normal', rng = Math.random) {
  const t = LEVELS[level] ?? LEVELS.normal;
  if (view.step === 'refute' && view.query?.responder === view.me) return { type: 'show', card: chooseShown(view, level, rng) };

  const know = knowledge(view, level);
  const answer = solved(know);
  const me = view.players[view.mySeat];
  const pos = view.pawns[me.suspect];
  const goals = answer ? [CORE] : roomGoals(know, pos);

  switch (view.step) {
    case 'start': {
      const o = view.options;
      if (o.accuse && answer) return { type: 'accuse', ...answer };
      if (o.suggest && !answer && (know.file.room.includes(pos) || rng() < 0.5)) return { type: 'suggest', ...hypothesis(view, know, level, rng) };
      if (o.tube && goals.includes(o.tube)) return { type: 'tube' };
      return { type: 'roll' };
    }
    case 'move': {
      const dests = [...Object.keys(view.reach.areas), ...Object.keys(view.reach.cells).map(Number)];
      if (rng() < t.wander) return { type: 'move', to: pickOne(dests, rng) };
      let best = [];
      let bestScore = Infinity;
      for (const d of dests) {
        const score = Math.min(...goals.map((g) => distance(d, g)));
        if (score < bestScore) { bestScore = score; best = [d]; } else if (score === bestScore) best.push(d);
      }
      // Nothing worth reaching this turn, but the module I am in is: stay and ask there.
      // (Not where I asked last time: the same question would bring the same answer.)
      const askedHere = view.suggestions.findLast((x) => x.by === view.me)?.room === pos;
      if (!answer && bestScore > 0 && know.file.room.includes(pos) && !askedHere) return { type: 'pass' };
      return { type: 'move', to: pickOne(best, rng) };
    }
    case 'suggest':
      return { type: 'suggest', ...hypothesis(view, know, level, rng) };
    case 'accuse':
      return answer ? { type: 'accuse', ...answer } : { type: 'pass' };
    default:
      return { type: 'pass' };
  }
}

/** The modules worth reaching: those that may be in the file (any other module if none). */
function roomGoals(know, pos) {
  const open = know.file.room.length > 1 ? know.file.room.filter((r) => r !== pos) : [];
  if (open.length) return open;
  return ROOMS.filter((r) => r !== pos);
}

/** The suspect and weapon to name. */
function hypothesis(view, know, level, rng) {
  const choose = (category) => {
    const unknown = know.file[category];
    if (level === 'easy') return pickOne(unknown.length ? unknown : CATEGORIES[category], rng);
    if (unknown.length > 1) {
      // Rather a card nobody is known to hold yet: the answer tells something new.
      const open = unknown.filter((c) => know.owners[c].size > 1);
      return pickOne(open.length ? open : unknown, rng);
    }
    // Category solved: name a card of my own (or the answer), so the others' answers speak
    // about the categories still open.
    const own = CATEGORIES[category].filter((c) => view.hand.includes(c));
    return pickOne(level === 'hard' && own.length ? own : unknown.length ? unknown : CATEGORIES[category], rng);
  };
  return { suspect: choose('suspect'), weapon: choose('weapon') };
}

/** The card shown to refute: one the asker has already seen from me, when there is one. */
function chooseShown(view, level, rng) {
  const options = view.query.matching;
  if (level !== 'easy') {
    const seen = new Set(view.suggestions.filter((s) => s.refuter === view.me && s.by === view.query.by).map((s) => s.card));
    const again = options.filter((c) => seen.has(c));
    if (again.length) return again[0];
    // Otherwise rather a module card: it tells the least about the suspects and weapons.
    const rooms = options.filter((c) => ROOMS.includes(c));
    if (level === 'hard' && rooms.length) return pickOne(rooms, rng);
  }
  return pickOne(options, rng);
}
