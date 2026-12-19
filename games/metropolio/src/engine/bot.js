// MetropolIO robots. They decide from their own view (`viewFor`), one action at a time: the
// platform asks again while the same robot still has the hand.
//
//   easy    buys while it has a little left, builds at random, never trades
//   normal  keeps a reserve, buys what completes its districts, builds up to three houses,
//           bids up to what a land is worth, accepts a trade that clearly pays
//   hard    weighs every land by how often pawns stop there and what it earns, reserves for
//           the rents in sight, offers trades that complete a district, builds towers

import {
  BOARD_SIZE, DECKS, GO_TO_JAIL, GROUPS, GROUP_SPACES, JAIL, JAIL_FINE, OWNABLE, SPACES, STATIONS, TOWER, UTILITIES, unmortgageCost,
} from './board.js';
import {
  cannotBuild, cannotMortgage, cannotUnmortgage, groupOf, houseCost, ownedBy, ownsGroup, rentOf, tradeable,
} from './rules.js';

const MIN_BID = 10;

// ---------------------------------------------------------------------------
// Where pawns stop: the stationary distribution of a turn's walk (dice, cards, the Contrôle
// robotique), computed once.
// ---------------------------------------------------------------------------

function landingOdds() {
  const dice = new Array(13).fill(0);
  for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) dice[a + b] += 1 / 36;
  const cardMoves = (deck, from) => {
    const out = new Map();
    const add = (to, w) => out.set(to, (out.get(to) ?? 0) + w);
    for (const { effect: e } of DECKS[deck]) {
      const w = 1 / DECKS[deck].length;
      if (e.goto != null) add(e.goto, w);
      else if (e.forward) add((from + e.forward) % BOARD_SIZE, w);
      else if (e.back) add((from - e.back + BOARD_SIZE) % BOARD_SIZE, w);
      else if (e.jail) add(JAIL, w);
      else if (e.nearest) {
        const list = e.nearest === 'station' ? STATIONS : UTILITIES;
        add(list.find((i) => i > from) ?? list[0], w);
      } else add(from, w);
    }
    return out;
  };
  let p = new Array(BOARD_SIZE).fill(1 / BOARD_SIZE);
  for (let it = 0; it < 120; it++) {
    const q = new Array(BOARD_SIZE).fill(0);
    for (let i = 0; i < BOARD_SIZE; i++) {
      for (let s = 2; s <= 12; s++) {
        let j = (i + s) % BOARD_SIZE;
        const w = p[i] * dice[s];
        if (j === GO_TO_JAIL) j = JAIL;
        if (SPACES[j].kind === 'card') for (const [to, cw] of cardMoves(SPACES[j].deck, j)) q[to === GO_TO_JAIL ? JAIL : to] += w * cw;
        else q[j] += w;
      }
    }
    p = q;
  }
  return p;
}

let odds = null;
/** How often a pawn ends a walk on each space (sums to 1). */
export const LANDING_ODDS = () => (odds ??= landingOdds());

// ---------------------------------------------------------------------------

const meOf = (view) => view.players.find((p) => p.id === view.me);
const othersOf = (view) => view.players.filter((p) => p.id !== view.me && !p.bankrupt);
const freeLands = (view) => OWNABLE.filter((i) => !view.props[i].owner).length;

/** Lands of the district of `index` that `id` would hold if it owned `index` too. */
function wouldComplete(view, id, index) {
  const g = groupOf(index);
  if (g == null) return false;
  return GROUP_SPACES[g].every((i) => i === index || view.props[i].owner === id);
}

/** What `id` would earn per opponent's turn on `index` with three houses (or as it stands). */
function expectedRent(view, index, houses = 3) {
  const space = SPACES[index];
  const rent = space.kind === 'lot' ? space.rents[houses] : space.kind === 'station' ? 50 : 28;
  return rent * LANDING_ODDS()[index];
}

/** Where a hard robot looks: how much more often than average pawns stop on `index`. */
const weight = (index, level) => (level === 'hard' ? 0.6 + 16 * LANDING_ODDS()[index] : 1);

/** What holding a whole district is worth, beyond its lands. */
const completion = (g, level) => {
  const lands = GROUP_SPACES[g];
  const top = lands[lands.length - 1];
  return (SPACES[top].price * 1.5 + GROUPS[g].house * 3) * (lands.reduce((s, i) => s + weight(i, level), 0) / lands.length);
};

/** A land on its own: its price, more for stations and utilities held together. */
function landValue(view, id, index, level) {
  const space = SPACES[index];
  let value = space.price;
  if (space.kind === 'station') value *= 1 + 0.3 * (STATIONS.filter((i) => i !== index && view.props[i].owner === id).length);
  else if (space.kind === 'utility' && UTILITIES.some((i) => i !== index && view.props[i].owner === id)) value *= 1.4;
  return value * weight(index, level) * (view.props[index].mortgaged ? 0.6 : 1);
}

/**
 * How well `id` stands on the board: its lands, its whole districts (and the ones it is one land
 * away from), minus a share of the districts its opponents hold whole (each opponent bears a part).
 */
function position(view, id, level) {
  let value = 0;
  for (const i of OWNABLE) if (view.props[i].owner === id) value += landValue(view, id, i, level);
  const players = view.players.filter((p) => !p.bankrupt);
  const victims = Math.max(1, players.length - 1);
  GROUP_SPACES.forEach((lands, g) => {
    const owners = lands.map((i) => view.props[i].owner);
    const missing = owners.filter((o) => o !== id).length;
    if (missing === 0) value += completion(g, level);
    else if (missing === 1) value += completion(g, level) * 0.25;
    else if (owners.every((o) => o && o === owners[0])) value -= completion(g, level) / victims;
  });
  return value;
}

const clone = (view) => ({ ...view, props: Object.fromEntries(Object.entries(view.props).map(([i, x]) => [i, { ...x }])) });
const withOwners = (view, changes) => {
  const next = clone(view);
  for (const [i, owner] of changes) next.props[i].owner = owner;
  return next;
};

/** What a land is worth to `id`: how much better it stands holding it than leaving it free. */
export function worth(view, id, index, level = 'normal') {
  const free = withOwners(view, [[index, null]]);
  return position(withOwners(view, [[index, id]]), id, level) - position(free, id, level);
}

/** What `id` would lose if `other` got `index` instead of nobody. */
function danger(view, other, index, level) {
  const free = withOwners(view, [[index, null]]);
  return position(free, view.me, level) - position(withOwners(view, [[index, other]]), view.me, level);
}

const CARD_VALUE = 40;
const REFUSAL_ROUNDS = 6;
const LONG_GAME = 60; // rounds

/** What a trade is worth to `id`: `receive` from `partner`, `give` to them; and its size. */
function balance(view, id, partner, receive, give, level) {
  const after = withOwners(view, [...receive.lands.map((i) => [i, id]), ...give.lands.map((i) => [i, partner])]);
  const delta = position(after, id, level) - position(view, id, level)
    + receive.cash - give.cash + (receive.cards.length - give.cards.length) * CARD_VALUE;
  const size = [...receive.lands, ...give.lands].reduce((s, i) => s + SPACES[i].price, 0) + receive.cash + give.cash;
  return { delta, size };
}

const RATE = { easy: 0.04, normal: 0.04, hard: 0.08 };
const margin = (size, level) => size * RATE[level] + 10;
const side = (cash = 0, lands = [], cards = []) => ({ cash, lands, cards });

/** The cash a robot keeps aside. */
function reserve(view, level) {
  if (level === 'easy') return 40;
  const rents = othersOf(view).flatMap((o) => ownedBy(view, o.id).map((i) => rentOf(view, i)));
  const top = Math.max(0, ...rents);
  if (level === 'hard') return Math.min(600, Math.max(80, top * 0.6, freeLands(view) > 6 ? 60 : 150));
  return Math.min(450, Math.max(120, top * 0.5));
}

export function wantsToBuy(view, level = 'normal', rng = Math.random) {
  const me = meOf(view);
  const index = view.offer;
  const price = SPACES[index].price;
  if (me.cash < price) return false;
  if (level === 'easy') return me.cash - price >= 30 + rng() * 120;
  const completes = wouldComplete(view, me.id, index);
  const blocks = othersOf(view).some((o) => wouldComplete(view, o.id, index));
  const floor = completes || blocks ? reserve(view, level) * 0.3 : reserve(view, level);
  return me.cash - price >= floor;
}

function auctionMove(view, level, rng) {
  const me = meOf(view);
  const a = view.auction;
  const index = a.index;
  const step = Math.max(MIN_BID, a.bid + (level === 'easy' ? 10 + 10 * Math.floor(rng() * 3) : 10));
  let limit;
  if (level === 'easy') limit = SPACES[index].price * (0.4 + 0.6 * rng());
  else {
    const mine = worth(view, me.id, index, level);
    const deny = Math.max(0, ...othersOf(view).map((o) => danger(view, o.id, index, level)));
    limit = Math.max(mine, deny) * (level === 'hard' ? 1 : 0.9);
    limit = Math.min(limit, me.cash - reserve(view, level) * 0.5);
  }
  return step <= limit && step <= me.cash ? { type: 'bid', amount: step } : { type: 'drop' };
}

function answerTrade(view, level) {
  const t = view.trade;
  const me = meOf(view);
  if (t.get.cash > me.cash) return { type: 'refuse' };
  const { delta, size } = balance(view, me.id, t.from, t.give, t.get, level);
  // An easy robot is wary, only a clear bargain, until the game drags on.
  const bar = level === 'easy' && view.round < LONG_GAME ? size * 0.2 + 25 : margin(size, level);
  return delta > bar ? { type: 'accept' } : { type: 'refuse' };
}

/**
 * A trade offer: the lands of another player that would complete one of the robot's districts
 * (or, when rich, bring it one land away), for credits or one of its spare lands plus credits,
 * priced so that the owner should accept. Null when nothing pays.
 */
function tradeIdea(view, level) {
  const me = meOf(view);
  const spare = me.cash - reserve(view, level);
  const near = (g) => g.filter((i) => view.props[i].owner !== me.id).length <= 1;
  const keep = new Set(GROUP_SPACES.filter(near).flat());
  const spareLands = ownedBy(view, me.id).filter((i) => !keep.has(i) && tradeable(view, i));
  let best = null;
  for (const partner of othersOf(view)) {
    const owner = partner.id;
    if ((view.tradeCount[owner] ?? 0) >= 1) continue;
    // After a refusal, let a few rounds go by.
    if (view.round - (view.refusals[`${me.id}>${owner}`] ?? -99) < REFUSAL_ROUNDS) continue;
    const wants = [];
    for (const g of GROUP_SPACES) {
      const missing = g.filter((i) => view.props[i].owner !== me.id);
      const theirs = missing.filter((i) => view.props[i].owner === owner && tradeable(view, i));
      if (!theirs.length) continue;
      if (theirs.length === missing.length && missing.length <= 2) wants.push(theirs);
      else if (spare > 800 && missing.length === 2) wants.push([theirs[0]]);
    }
    for (const lands of wants) {
      const want = side(0, lands);
      for (const offered of [[], ...spareLands.map((i) => [i])]) {
        const theirs = balance(view, owner, me.id, side(0, offered), want, level);
        // The owner wants delta + cash > margin(size + cash).
        const cash = Math.max(0, Math.ceil(((margin(theirs.size, level) - theirs.delta) / (1 - RATE[level]) + 5) / 10) * 10);
        if (cash > spare) continue;
        const mine = balance(view, me.id, owner, want, side(cash, offered), level);
        if (mine.delta > 20 && (!best || mine.delta > best.net)) {
          best = { net: mine.delta, action: { type: 'propose', to: owner, give: side(cash, offered), get: want } };
        }
      }
    }
  }
  return best?.action ?? null;
}

const inWhole = (view, id, i) => groupOf(i) != null && ownsGroup(view, id, groupOf(i));
const DEVELOPED = 3; // three houses: where rents jump the most for the money

function manageMove(view, level, rng) {
  const me = meOf(view);
  const keep = reserve(view, level);
  const mine = ownedBy(view, me.id);

  if (level === 'easy') {
    const buildable = mine.filter((i) => !cannotBuild(view, me.id, i, me.cash));
    if (buildable.length && me.cash > 350 && rng() < 0.5) return { type: 'build', index: buildable[Math.floor(rng() * buildable.length)] };
    return null;
  }

  // A whole district with a mortgage cannot be built on: lift it first.
  const blocked = mine.filter((i) => inWhole(view, me.id, i) && !cannotUnmortgage(view, me.id, i, me.cash));
  const liftFloor = level === 'hard' ? keep * 0.5 : keep;
  if (blocked.length && me.cash - unmortgageCost(blocked[0]) >= liftFloor) return { type: 'unmortgage', index: blocked[0] };

  // Build evenly, the busiest lands first; a hard robot builds harder up to three houses.
  const cap = level === 'hard' || me.cash > 1500 ? TOWER : DEVELOPED;
  const floorFor = (i) => (level === 'hard' && view.props[i].houses < DEVELOPED ? keep * 0.5 : keep);
  const best = mine
    .filter((i) => !cannotBuild(view, me.id, i, me.cash) && view.props[i].houses < cap && me.cash - houseCost(i) >= floorFor(i))
    .sort((a, b) => (view.props[a].houses - view.props[b].houses) || (expectedRent(view, b) - expectedRent(view, a)));
  if (best.length) return { type: 'build', index: best[0] };

  // Hard: lone lands are mortgaged to bring a district up to three houses.
  const toDevelop = mine.filter((i) => !cannotBuild(view, me.id, i, Infinity) && view.props[i].houses < DEVELOPED);
  if (level === 'hard' && toDevelop.length && view.phase !== 'buy') {
    const cost = Math.min(...toDevelop.map(houseCost));
    const loose = mine
      .filter((i) => !cannotMortgage(view, me.id, i) && !inWhole(view, me.id, i))
      .sort((a, b) => worth(view, me.id, a, level) - worth(view, me.id, b, level));
    if (loose.length && me.cash + SPACES[loose[0]].price / 2 - cost >= keep * 0.5) return { type: 'mortgage', index: loose[0] };
  }

  // Other mortgages are lifted when rich, and when nothing is left to develop.
  const lift = mine.filter((i) => !cannotUnmortgage(view, me.id, i, me.cash));
  if (lift.length && !toDevelop.length && me.cash - unmortgageCost(lift[0]) > keep * 1.5) return { type: 'unmortgage', index: lift[0] };

  if (view.phase !== 'debt' && view.phase !== 'buy' && (view.round + me.seat) % 3 === 0) {
    const idea = tradeIdea(view, level);
    if (idea) return idea;
  }
  return null;
}

function jailMove(view, level, rng) {
  const me = meOf(view);
  if (level === 'easy') {
    if (rng() < 0.5 && me.jailCards.length) return { type: 'useJailCard' };
    return { type: 'roll' };
  }
  // Early on, the board is worth roaming; later the Cryo-cellule is a safe place to wait.
  const early = freeLands(view) > (level === 'hard' ? 8 : 4);
  if (early && me.jailCards.length) return { type: 'useJailCard' };
  if (early && me.cash - JAIL_FINE > reserve(view, level)) return { type: 'payJail' };
  return { type: 'roll' };
}

/** One action for the robot `view.me`. */
export function decide(view, level = 'normal', rng = Math.random) {
  const me = meOf(view);
  switch (view.phase) {
    case 'debt': return { type: 'autoRaise' };
    case 'trade': return answerTrade(view, level);
    case 'auction': return auctionMove(view, level, rng);
    case 'buy': {
      if (wantsToBuy(view, level, rng)) return { type: 'buy' };
      // Worth a mortgage: the last land of a district.
      if (level !== 'easy' && me.cash < SPACES[view.offer].price && wouldComplete(view, me.id, view.offer)) {
        const loose = ownedBy(view, me.id).filter((i) => !cannotMortgage(view, me.id, i) && !wouldComplete(view, me.id, i));
        const total = loose.reduce((s, i) => s + SPACES[i].price / 2, 0);
        if (loose.length && me.cash + total >= SPACES[view.offer].price + reserve(view, level) * 0.3) return { type: 'mortgage', index: loose[0] };
      }
      return { type: 'decline' };
    }
    case 'roll':
    case 'end': {
      const move = manageMove(view, level, rng);
      if (move) return move;
      if (view.phase === 'end') return { type: 'endTurn' };
      return me.jailed ? jailMove(view, level, rng) : { type: 'roll' };
    }
    default: return { type: 'endTurn' };
  }
}
