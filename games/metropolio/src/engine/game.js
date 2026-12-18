// MetropolIO: buy lands in a retro-futuristic city, build, and ruin the others. 2 to 6 players.
// Pure apart from the injected rng; the state is mutated in place and a refused action changes
// nothing.
//
// Phases:
//   'roll'     the player to move may manage (build, sell, mortgage, trade, leave the Cryo-cellule)
//              then throws the dice
//   'moving'   the pawn walks (a pause: `advance`), then the space is settled
//   'card'     a card is shown (a pause: `advance`), then it takes effect
//   'buy'      a free land: buy it, or decline and it goes to auction
//   'auction'  around the table: bid higher or drop out for good
//   'trade'    a trade offer waits for its answer (accept, refuse, counter)
//   'debt'     someone owes more than they hold: they raise funds, then pay or go bankrupt
//   'end'      the dice are done: manage, then end the turn
//   'over'     the game is finished
//
// Options (`settings`): `startCash`, `limit` ('none', 'r10'… rounds, 'm30'… minutes: then the
// largest worth wins), `dealt` (lands dealt at the start), `pot` (the park collects what the
// players pay to the bank because of spaces and cards), `botLevel`.

import {
  BOARD_SIZE, DECKS, GO, GO_TO_JAIL, GROUP_SPACES, HOUSE_STOCK, JAIL, JAIL_FINE, MAX_JAIL_TRIES, OWNABLE, SALARY, SPACES, STATIONS,
  TOWER, TOWER_STOCK, UTILITIES, cardById, mortgageValue, unmortgageCost,
} from './board.js';
import {
  buildingsOf, cannotBuild, cannotMortgage, cannotSell, cannotUnmortgage, groupBuildings, groupOf, houseCost, netWorth, ownedBy, ownsGroup,
  rentOf, saleOf, tradeable,
} from './rules.js';
import { decide, wantsToBuy } from './bot.js';

export class GameError extends Error {
  constructor(code, details) {
    super(code);
    this.name = 'GameError';
    this.code = code;
    if (details !== undefined) this.details = details;
  }
}

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;
export const START_CASH = [1000, 1500, 2000];
export const LIMITS = ['none', 'r10', 'r20', 'r30', 'm30', 'm45', 'm60', 'm90'];
export const DEALT = [0, 2, 3];
export const BOT_LEVELS = ['easy', 'normal', 'hard'];
export const MIN_BID = 10;
export const TRADES_PER_TARGET = 3; // new offers per turn and per player
export const TRADE_VERSIONS = 6; // offers and counter-offers in one negotiation
const LOG_SIZE = 60;

const playerOf = (game, id) => game.players.find((p) => p.id === id);
const seatOf = (game, id) => game.players.findIndex((p) => p.id === id);
const alive = (game) => game.players.filter((p) => !p.bankrupt);
const die = (rng) => 1 + Math.floor(rng() * 6);

/** What a player did in the game, for the trophies at the end. */
function newStats() {
  return { rentIn: 0, rentOut: 0, bestRent: 0, built: 0, bought: 0, laps: 0, frozen: 0, doubles: 0, trades: 0 };
}
const stat = (game, id, key, add = 1) => { const s = game.stats?.[id]; if (s) s[key] += add; };

function log(game, event) {
  game.eventId += 1;
  game.log.push({ id: game.eventId, round: game.round, ...event });
  if (game.log.length > LOG_SIZE) game.log.shift();
}

export function shuffle(list, rng = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** `'r20'` → `{ rounds: 20 }`, `'m45'` → `{ minutes: 45 }`, `'none'` → `{}`. */
export function parseLimit(limit) {
  const m = /^([rm])(\d+)$/.exec(limit ?? '');
  if (!m) return {};
  return m[1] === 'r' ? { rounds: Number(m[2]) } : { minutes: Number(m[2]) };
}

// ---------------------------------------------------------------------------

/**
 * @param {{ playerIds: string[], botIds?: string[], settings?: object, rng?: () => number, now?: number }} opts
 */
export function createGame({ playerIds, botIds = [], settings = {}, rng = Math.random, now = Date.now() }) {
  const n = playerIds.length;
  if (n < MIN_PLAYERS || n > MAX_PLAYERS) throw new GameError('PLAYER_COUNT', { min: MIN_PLAYERS, max: MAX_PLAYERS });
  const startCash = START_CASH.includes(settings.startCash) ? settings.startCash : 1500;
  const game = {
    status: 'playing',
    phase: 'roll',
    startCash,
    limit: LIMITS.includes(settings.limit) ? settings.limit : 'none',
    dealt: DEALT.includes(settings.dealt) ? settings.dealt : 0,
    potOption: settings.pot === true,
    botLevel: BOT_LEVELS.includes(settings.botLevel) ? settings.botLevel : 'normal',
    // The order of play is drawn: seats follow it.
    players: shuffle(playerIds, rng).map((id) => ({
      id, isBot: botIds.includes(id), cash: startCash, pos: GO, jailed: false, jailTries: 0, jailCards: [], bankrupt: false, bankruptAt: null,
    })),
    props: Object.fromEntries(OWNABLE.map((i) => [i, { owner: null, houses: 0, mortgaged: false }])),
    bank: { houses: HOUSE_STOCK, towers: TOWER_STOCK },
    decks: { signal: shuffle(DECKS.signal.map((c) => c.id), rng), civic: shuffle(DECKS.civic.map((c) => c.id), rng) },
    pot: 0,
    turn: null,
    round: 1,
    startedAt: now,
    clock: now, // the platform's time at the last action: for a limit in minutes
    dice: null,
    doubles: 0,
    again: false, // a double was thrown: the same player throws again
    move: null, // { playerId, from, to, steps, back, salary, dice }: the walk being shown (dice: it waits for them)
    undo: null, // the last build, sale or mortgage, which its player may take back
    drafting: null, // the player to act who is putting a trade together (their clock stops)
    card: null, // { deck, id, playerId }: the card being shown
    landing: null, // { stationTimes, utilityTen }: what a card asks of the next rent
    offer: null, // the free land in 'buy'
    auction: null, // { index, bid, leader, bidders, at }
    trade: null, // { from, to, give, get, version, back }
    tradeCount: {}, // offers made this turn, by target
    refusals: {}, // 'from>to': the round of the last refusal (robots wait before asking again)
    debts: [], // { debtor, creditor, amount, reason }: creditor null = the bank, 'each' = every other player
    resume: null, // what follows once the debts are settled
    worthHistory: [], // per round: { [id]: worth }
    stats: Object.fromEntries(playerIds.map((id) => [id, newStats()])), // for the trophies at the end
    bankruptcies: 0,
    log: [],
    eventId: 0,
    seq: 0,
    winnerId: null,
    results: null,
  };
  if (game.dealt) dealLands(game, rng);
  startTurn(game, game.players[0].id);
  return game;
}

/** The `dealt` option: lands drawn for each player, never a whole district. */
function dealLands(game, rng) {
  const n = game.players.length;
  for (let tries = 0; tries < 100; tries++) {
    const lands = shuffle(OWNABLE, rng).slice(0, n * game.dealt);
    const hands = game.players.map((_, s) => lands.filter((_, k) => k % n === s));
    const whole = hands.some((hand) => GROUP_SPACES.some((g) => g.every((i) => hand.includes(i))));
    if (whole && tries < 99) continue;
    hands.forEach((hand, s) => { for (const i of hand) game.props[i].owner = game.players[s].id; });
    log(game, { type: 'dealt', lands: Object.fromEntries(game.players.map((p, s) => [p.id, hands[s]])) });
    return;
  }
}

function startTurn(game, id) {
  Object.assign(game, {
    turn: id, phase: 'roll', dice: null, doubles: 0, again: false, move: null, card: null, landing: null, offer: null, tradeCount: {},
  });
  log(game, { type: 'turn', playerId: id });
}

// ---------------------------------------------------------------------------
// Money. A payment the payer cannot make becomes a debt: the game waits in 'debt' until the
// debtor pays or goes bankrupt, then goes on with `game.resume`.
// ---------------------------------------------------------------------------

/** Money to the bank because of a space or a card: it may feed the park's pot. */
function toBank(game, amount, fromPot) {
  if (fromPot && game.potOption) game.pot += amount;
}

function pay(game, debt) {
  const p = playerOf(game, debt.debtor);
  p.cash -= debt.amount;
  if (debt.creditor === 'each') {
    const others = alive(game).filter((o) => o.id !== p.id);
    const share = debt.amount / others.length;
    for (const o of others) o.cash += share;
  } else if (debt.creditor) {
    playerOf(game, debt.creditor).cash += debt.amount;
  } else {
    toBank(game, debt.amount, debt.pot);
  }
  log(game, { type: 'pay', playerId: p.id, to: debt.creditor, amount: debt.amount, reason: debt.reason });
}

/** Pays at once when possible, otherwise queues the debt. */
function charge(game, debtor, amount, creditor, reason, pot = false) {
  if (amount <= 0) return;
  const debt = { debtor, creditor, amount, reason, pot };
  if (playerOf(game, debtor).cash >= amount) pay(game, debt);
  else game.debts.push(debt);
}

/** After a step that may have charged someone: wait for the debts, or go on. */
function then(game, next) {
  if (game.status !== 'playing') return;
  if (game.debts.length) {
    game.resume = next;
    game.phase = 'debt';
    log(game, { type: 'debt', playerId: game.debts[0].debtor, amount: game.debts[0].amount, to: game.debts[0].creditor });
    return;
  }
  run(game, next);
}

function run(game, next) {
  const active = playerOf(game, game.turn);
  if (active.bankrupt) { nextTurn(game); return; }
  if (next.kind === 'move') startMove(game, active, next);
  else if (next.kind === 'phase') game.phase = next.phase;
  else afterSpace(game);
}

function settleDebt(game) {
  game.debts.shift();
  // Debts towards a player who went bankrupt meanwhile go to the bank.
  if (game.debts.length) {
    game.phase = 'debt';
    log(game, { type: 'debt', playerId: game.debts[0].debtor, amount: game.debts[0].amount, to: game.debts[0].creditor });
    return;
  }
  const next = game.resume;
  game.resume = null;
  run(game, next);
}

function goBankrupt(game, debt) {
  const p = playerOf(game, debt.debtor);
  const creditor = debt.creditor && debt.creditor !== 'each' ? playerOf(game, debt.creditor) : null;
  // Every building goes back to the bank, at half price.
  for (const i of ownedBy(game, p.id)) {
    const prop = game.props[i];
    if (!prop.houses) continue;
    p.cash += (prop.houses * houseCost(i)) / 2;
    if (prop.houses === TOWER) game.bank.towers += 1;
    else game.bank.houses += prop.houses;
    prop.houses = 0;
  }
  if (creditor) {
    creditor.cash += p.cash;
    for (const i of ownedBy(game, p.id)) game.props[i].owner = creditor.id; // mortgages stay
    creditor.jailCards.push(...p.jailCards);
  } else {
    const others = alive(game).filter((o) => o.id !== p.id);
    if (debt.creditor === 'each') for (const o of others) o.cash += Math.floor(p.cash / others.length);
    for (const i of ownedBy(game, p.id)) Object.assign(game.props[i], { owner: null, mortgaged: false });
    for (const c of p.jailCards) game.decks[c.startsWith('s') ? 'signal' : 'civic'].push(c);
  }
  game.bankruptcies += 1;
  Object.assign(p, { cash: 0, jailCards: [], jailed: false, jailTries: 0, bankrupt: true, bankruptAt: game.bankruptcies });
  log(game, { type: 'bankrupt', playerId: p.id, to: creditor?.id ?? null });
  game.debts = game.debts.filter((d, k) => k === 0 || d.debtor !== p.id);
  for (const d of game.debts) if (d.creditor === p.id) d.creditor = null;
  if (alive(game).length <= 1) finish(game, 'last');
}

// ---------------------------------------------------------------------------
// Moves
// ---------------------------------------------------------------------------

function startMove(game, p, { steps, to, back = false, salary = true, dice = false }) {
  const from = p.pos;
  const dest = to ?? (back ? (from - steps + BOARD_SIZE) % BOARD_SIZE : (from + steps) % BOARD_SIZE);
  const walked = back ? steps : (dest - from + BOARD_SIZE) % BOARD_SIZE || BOARD_SIZE;
  const passGo = !back && salary && from + walked >= BOARD_SIZE;
  p.pos = dest;
  // `dice`: the walk follows a throw, and waits for the dice to land.
  game.move = { playerId: p.id, from, to: dest, steps: walked, back, salary: passGo, dice };
  if (passGo) { p.cash += SALARY; stat(game, p.id, 'laps'); }
  log(game, { type: 'move', playerId: p.id, from, to: dest, steps: walked, back, salary: passGo, dice });
  game.phase = 'moving';
}

function sendToJail(game, p) {
  const from = p.pos;
  Object.assign(p, { pos: JAIL, jailed: true, jailTries: 0 });
  game.again = false;
  log(game, { type: 'jail', playerId: p.id, from });
  stat(game, p.id, 'frozen');
  game.phase = 'end';
}

/** The pawn has arrived: settle the space. */
function land(game) {
  const p = playerOf(game, game.turn);
  const space = SPACES[p.pos];
  game.move = null;
  if (game.props[p.pos]) {
    const prop = game.props[p.pos];
    if (!prop.owner) {
      game.offer = p.pos;
      game.phase = 'buy';
      return;
    }
    if (prop.owner !== p.id && !prop.mortgaged) {
      const total = game.dice ? game.dice[0] + game.dice[1] : 7;
      const amount = rentOf(game, p.pos, { dice: total, ...game.landing });
      log(game, { type: 'rent', playerId: p.id, to: prop.owner, index: p.pos, amount });
      stat(game, prop.owner, 'rentIn', amount);
      stat(game, p.id, 'rentOut', amount);
      if (game.stats?.[prop.owner]) game.stats[prop.owner].bestRent = Math.max(game.stats[prop.owner].bestRent, amount);
      charge(game, p.id, amount, prop.owner, 'rent');
    }
    then(game, { kind: 'after' });
    return;
  }
  if (space.kind === 'card') {
    const deck = game.decks[space.deck];
    const id = deck.shift();
    if (!cardById(id).effect.jailCard) deck.push(id);
    game.card = { deck: space.deck, id, playerId: p.id };
    log(game, { type: 'card', playerId: p.id, deck: space.deck, card: id });
    game.phase = 'card';
    return;
  }
  if (space.kind === 'tax') {
    log(game, { type: 'tax', playerId: p.id, index: p.pos, amount: space.amount });
    charge(game, p.id, space.amount, null, 'tax', true);
    then(game, { kind: 'after' });
    return;
  }
  if (space.kind === 'park' && game.potOption && game.pot > 0) {
    log(game, { type: 'pot', playerId: p.id, amount: game.pot });
    p.cash += game.pot;
    game.pot = 0;
  }
  if (space.kind === 'goToJail') { sendToJail(game, p); return; }
  afterSpace(game);
}

/** The space is settled: throw again after a double, otherwise the end of the turn. */
function afterSpace(game) {
  const p = playerOf(game, game.turn);
  game.landing = null;
  game.offer = null;
  game.auction = null;
  game.phase = game.again && !p.jailed ? 'roll' : 'end';
  if (game.phase === 'roll') game.dice = null;
}

function applyCard(game) {
  const { id, playerId } = game.card;
  const p = playerOf(game, playerId);
  const e = cardById(id).effect;
  game.card = null;
  if (e.goto != null) { startMove(game, p, { to: e.goto }); return; }
  if (e.forward) { startMove(game, p, { steps: e.forward }); return; }
  if (e.back) { startMove(game, p, { steps: e.back, back: true }); return; }
  if (e.nearest) {
    const list = e.nearest === 'station' ? STATIONS : UTILITIES;
    const to = list.find((i) => i > p.pos) ?? list[0];
    game.landing = e.nearest === 'station' ? { stationTimes: 2 } : { utilityTen: true };
    startMove(game, p, { to });
    return;
  }
  if (e.jail) { sendToJail(game, p); return; }
  if (e.jailCard) p.jailCards.push(id);
  if (e.collect) p.cash += e.collect;
  if (e.pay) charge(game, p.id, e.pay, null, 'card', true);
  if (e.repairs) {
    const { houses, towers } = buildingsOf(game, p.id);
    charge(game, p.id, houses * e.repairs[0] + towers * e.repairs[1], null, 'repairs', true);
  }
  if (e.payEach) charge(game, p.id, e.payEach * (alive(game).length - 1), 'each', 'card');
  if (e.collectEach) for (const o of alive(game)) if (o.id !== p.id) charge(game, o.id, e.collectEach, p.id, 'card');
  then(game, { kind: 'after' });
}

function nextTurn(game) {
  if (game.status !== 'playing') return;
  const n = game.players.length;
  const seat = seatOf(game, game.turn);
  let next = seat;
  do next = (next + 1) % n; while (game.players[next].bankrupt);
  if (next <= seat) {
    // A round of the table is over.
    game.worthHistory.push(Object.fromEntries(game.players.map((p) => [p.id, p.bankrupt ? 0 : netWorth(game, p)])));
    const limit = parseLimit(game.limit);
    const elapsed = (game.clock ?? game.startedAt) - game.startedAt;
    if ((limit.rounds && game.round >= limit.rounds) || (limit.minutes && elapsed >= limit.minutes * 60_000)) {
      finish(game, 'limit');
      return;
    }
    game.round += 1;
  }
  startTurn(game, game.players[next].id);
}

function finish(game, reason) {
  const worth = (p) => (p.bankrupt ? 0 : netWorth(game, p));
  const ranking = [...game.players].sort((a, b) => (
    (a.bankrupt - b.bankrupt) || (worth(b) - worth(a)) || (b.cash - a.cash) || ((b.bankruptAt ?? 0) - (a.bankruptAt ?? 0))
  ));
  if (game.worthHistory.length === 0 || reason === 'last') {
    game.worthHistory.push(Object.fromEntries(game.players.map((p) => [p.id, worth(p)])));
  }
  Object.assign(game, {
    status: 'finished',
    phase: 'over',
    winnerId: ranking[0].id,
    debts: [],
    trade: null,
    auction: null,
    results: {
      reason,
      ranking: ranking.map((p) => ({ id: p.id, worth: worth(p), cash: p.cash, bankrupt: p.bankrupt, bankruptAt: p.bankruptAt })),
    },
  });
  log(game, { type: 'over', winnerId: ranking[0].id, reason });
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

/** Who the game waits for, or null during a pause. */
export function actorOf(game) {
  if (game.status !== 'playing') return null;
  switch (game.phase) {
    case 'roll': case 'buy': case 'end': return game.turn;
    case 'auction': return game.auction.at;
    case 'trade': return game.trade.to;
    case 'debt': return game.debts[0].debtor;
    default: return null;
  }
}

const MANAGE = { build: ['roll', 'buy', 'end'], unmortgage: ['roll', 'buy', 'end'], sell: ['roll', 'buy', 'end', 'debt'], mortgage: ['roll', 'buy', 'end', 'debt'] };

export function act(game, playerId, action, { rng = Math.random, now } = {}) {
  if (game.status !== 'playing') throw new GameError('GAME_OVER');
  if (now != null) game.clock = now;
  const p = playerOf(game, playerId);
  if (!p) throw new GameError('NOT_IN_GAME');
  if (actorOf(game) !== playerId) throw new GameError('NOT_YOUR_TURN');
  const type = action?.type;
  if (type === 'draft') {
    // Putting an offer together takes time: the turn clock stops until it is sent or dropped.
    if (!['roll', 'end', 'debt'].includes(game.phase)) throw new GameError('WRONG_PHASE');
    const on = action.on !== false;
    if ((game.drafting === playerId) === on) return;
    game.drafting = on ? playerId : null;
    game.seq += 1;
    return;
  }
  let undo = null;
  if (MANAGE[type]) {
    if (!MANAGE[type].includes(game.phase)) throw new GameError('WRONG_PHASE');
    undo = manage(game, p, type, action.index);
  } else if (type === 'undo') undoManage(game, p);
  else if (type === 'roll') roll(game, p, rng);
  else if (type === 'payJail' || type === 'useJailCard') leaveJail(game, p, type);
  else if (type === 'buy' || type === 'decline') answerOffer(game, p, type);
  else if (type === 'bid' || type === 'drop') auctionMove(game, p, type, action.amount);
  else if (type === 'propose') propose(game, p, action);
  else if (type === 'accept' || type === 'refuse' || type === 'counter') answerTrade(game, p, type, action);
  else if (type === 'pay' || type === 'bankrupt' || type === 'autoRaise') settle(game, p, type);
  else if (type === 'endTurn') {
    if (game.phase !== 'end') throw new GameError('WRONG_PHASE');
    log(game, { type: 'endTurn', playerId });
    nextTurn(game);
  } else throw new GameError('INVALID_ACTION');
  // Only the very last move can be taken back, before anything else happens.
  game.undo = undo;
  // A build or a mortgage to fund the offer keeps the clock stopped; a sent offer, a throw or
  // the end of the turn restart it.
  if (game.drafting && (type === 'propose' || actorOf(game) !== game.drafting || !['roll', 'end', 'debt'].includes(game.phase))) game.drafting = null;
  game.seq += 1;
}

/** Takes back the last build, sale or mortgage of `p`, exactly (no interest, no loss). */
function undoManage(game, p) {
  const u = game.undo;
  if (!u || u.playerId !== p.id) throw new GameError('NOTHING_TO_UNDO');
  Object.assign(game.props[u.index], u.prop);
  game.bank = { ...u.bank };
  p.cash = u.cash;
  if (game.stats?.[p.id]) game.stats[p.id].built = u.built;
  log(game, { type: 'undo', playerId: p.id, what: u.type, index: u.index });
}

function manage(game, p, type, index) {
  if (!Number.isInteger(index) || !game.props[index]) throw new GameError('NOT_OWNABLE');
  const prop = game.props[index];
  const before = { playerId: p.id, type, index, prop: { ...prop }, bank: { ...game.bank }, cash: p.cash, built: game.stats?.[p.id]?.built ?? 0 };
  const why = {
    build: () => cannotBuild(game, p.id, index, p.cash),
    sell: () => cannotSell(game, p.id, index),
    mortgage: () => cannotMortgage(game, p.id, index),
    unmortgage: () => cannotUnmortgage(game, p.id, index, p.cash),
  }[type]();
  if (why) throw new GameError(why);
  if (type === 'build') {
    if (prop.houses === TOWER - 1) { game.bank.towers -= 1; game.bank.houses += TOWER - 1; } else game.bank.houses -= 1;
    prop.houses += 1;
    p.cash -= houseCost(index);
    stat(game, p.id, 'built');
  } else if (type === 'sell') {
    const { houses, refund } = saleOf(game, index);
    if (prop.houses === TOWER) { game.bank.towers += 1; game.bank.houses -= houses; } else game.bank.houses += 1;
    prop.houses = houses;
    p.cash += refund;
  } else if (type === 'mortgage') {
    prop.mortgaged = true;
    p.cash += mortgageValue(index);
  } else {
    prop.mortgaged = false;
    p.cash -= unmortgageCost(index);
  }
  log(game, { type, playerId: p.id, index, houses: prop.houses });
  return before;
}

function roll(game, p, rng) {
  if (game.phase !== 'roll') throw new GameError('WRONG_PHASE');
  const dice = [die(rng), die(rng)];
  const double = dice[0] === dice[1];
  game.dice = dice;
  log(game, { type: 'roll', playerId: p.id, dice, jailed: p.jailed });
  if (double) stat(game, p.id, 'doubles');
  if (p.jailed) {
    if (double) {
      Object.assign(p, { jailed: false, jailTries: 0 });
      log(game, { type: 'free', playerId: p.id, how: 'double' });
      startMove(game, p, { steps: dice[0] + dice[1], dice: true });
      return;
    }
    p.jailTries += 1;
    if (p.jailTries < MAX_JAIL_TRIES) { game.phase = 'end'; return; }
    // The last try failed: the fine is due, then the pawn walks.
    Object.assign(p, { jailed: false, jailTries: 0 });
    log(game, { type: 'free', playerId: p.id, how: 'fine' });
    charge(game, p.id, JAIL_FINE, null, 'jail', true);
    then(game, { kind: 'move', steps: dice[0] + dice[1], dice: true });
    return;
  }
  if (double) {
    game.doubles += 1;
    if (game.doubles >= 3) { log(game, { type: 'speeding', playerId: p.id }); sendToJail(game, p); return; }
  }
  game.again = double;
  startMove(game, p, { steps: dice[0] + dice[1], dice: true });
}

function leaveJail(game, p, type) {
  if (game.phase !== 'roll') throw new GameError('WRONG_PHASE');
  if (!p.jailed) throw new GameError('NOT_IN_JAIL');
  if (type === 'payJail') {
    if (p.cash < JAIL_FINE) throw new GameError('NOT_ENOUGH_CASH');
    p.cash -= JAIL_FINE;
    toBank(game, JAIL_FINE, true);
  } else {
    const card = p.jailCards.shift();
    if (!card) throw new GameError('NO_JAIL_CARD');
    game.decks[card.startsWith('s') ? 'signal' : 'civic'].push(card);
  }
  Object.assign(p, { jailed: false, jailTries: 0 });
  log(game, { type: 'free', playerId: p.id, how: type === 'payJail' ? 'pay' : 'card' });
}

function answerOffer(game, p, type) {
  if (game.phase !== 'buy') throw new GameError('WRONG_PHASE');
  const index = game.offer;
  if (type === 'buy') {
    if (p.cash < SPACES[index].price) throw new GameError('NOT_ENOUGH_CASH');
    p.cash -= SPACES[index].price;
    game.props[index].owner = p.id;
    log(game, { type: 'buy', playerId: p.id, index, price: SPACES[index].price });
    stat(game, p.id, 'bought');
    afterSpace(game);
    return;
  }
  // Around the table from the next player; the one who declined bids too, last.
  const seat = seatOf(game, p.id);
  const n = game.players.length;
  const bidders = Array.from({ length: n }, (_, k) => game.players[(seat + 1 + k) % n]).filter((o) => !o.bankrupt).map((o) => o.id);
  game.auction = { index, bid: 0, leader: null, bidders, at: null };
  game.offer = null;
  game.phase = 'auction';
  log(game, { type: 'auction', playerId: p.id, index });
  nextBidder(game, p.id);
}

/** The next one still in after `fromId`, who is not leading. Whoever cannot outbid the leader
 * leaves by themselves; when nobody is left, the land is sold (or stays with the bank). */
function nextBidder(game, fromId) {
  const a = game.auction;
  const order = game.players.map((o) => o.id);
  const from = order.indexOf(fromId);
  for (let k = 1; k <= order.length; k++) {
    const id = order[(from + k) % order.length];
    if (!a.bidders.includes(id) || id === a.leader) continue;
    if (playerOf(game, id).cash < Math.max(MIN_BID, a.bid + 1)) {
      a.bidders = a.bidders.filter((x) => x !== id);
      log(game, { type: 'drop', playerId: id, auto: true });
      continue;
    }
    a.at = id;
    return;
  }
  if (a.leader) {
    const winner = playerOf(game, a.leader);
    winner.cash -= a.bid;
    game.props[a.index].owner = winner.id;
    log(game, { type: 'sold', playerId: winner.id, index: a.index, price: a.bid });
    stat(game, winner.id, 'bought');
  } else log(game, { type: 'unsold', index: a.index });
  afterSpace(game);
}

function auctionMove(game, p, type, amount) {
  if (game.phase !== 'auction') throw new GameError('WRONG_PHASE');
  const a = game.auction;
  if (type === 'bid') {
    if (!Number.isInteger(amount) || amount < Math.max(MIN_BID, a.bid + 1)) throw new GameError('BID_TOO_LOW', { min: Math.max(MIN_BID, a.bid + 1) });
    if (amount > p.cash) throw new GameError('NOT_ENOUGH_CASH');
    a.bid = amount;
    a.leader = p.id;
    log(game, { type: 'bid', playerId: p.id, amount });
  } else {
    a.bidders = a.bidders.filter((id) => id !== p.id);
    log(game, { type: 'drop', playerId: p.id });
  }
  nextBidder(game, p.id);
}

// ---------------------------------------------------------------------------
// Trades: lands (of districts without buildings), credits and Cryo-cellule cards, both ways.
// ---------------------------------------------------------------------------

const emptySide = () => ({ cash: 0, lands: [], cards: [] });

function normSide(side) {
  const s = { ...emptySide(), ...(side ?? {}) };
  if (!Number.isInteger(s.cash) || s.cash < 0 || !Array.isArray(s.lands) || !Array.isArray(s.cards)) throw new GameError('INVALID_TRADE');
  return { cash: s.cash, lands: [...new Set(s.lands)], cards: [...new Set(s.cards)] };
}

/** Throws when `who` cannot hand over `side` now. */
function checkSide(game, who, side) {
  if (side.cash > who.cash) throw new GameError('NOT_ENOUGH_CASH', { playerId: who.id });
  for (const i of side.lands) {
    if (game.props[i]?.owner !== who.id) throw new GameError('NOT_YOURS', { index: i });
    if (!tradeable(game, i)) throw new GameError('SELL_BUILDINGS_FIRST', { index: i });
  }
  for (const c of side.cards) if (!who.jailCards.includes(c)) throw new GameError('NO_JAIL_CARD');
}

function checkOffer(game, from, to, give, get) {
  if (!to || to.bankrupt || to.id === from.id) throw new GameError('INVALID_TRADE');
  const nothing = (s) => !s.cash && !s.lands.length && !s.cards.length;
  if (nothing(give) && nothing(get)) throw new GameError('INVALID_TRADE');
  checkSide(game, from, give);
  checkSide(game, to, get);
}

function propose(game, p, action) {
  if (!['roll', 'end', 'debt'].includes(game.phase)) throw new GameError('WRONG_PHASE');
  const to = playerOf(game, action.to);
  const give = normSide(action.give);
  const get = normSide(action.get);
  checkOffer(game, p, to, give, get);
  if ((game.tradeCount[to.id] ?? 0) >= TRADES_PER_TARGET) throw new GameError('TRADE_LIMIT', { max: TRADES_PER_TARGET });
  game.tradeCount[to.id] = (game.tradeCount[to.id] ?? 0) + 1;
  game.trade = { from: p.id, to: to.id, give, get, version: 1, back: game.phase };
  game.phase = 'trade';
  log(game, { type: 'propose', playerId: p.id, to: to.id });
}

function answerTrade(game, p, type, action) {
  if (game.phase !== 'trade') throw new GameError('WRONG_PHASE');
  const t = game.trade;
  const from = playerOf(game, t.from);
  if (type === 'counter') {
    if (t.version >= TRADE_VERSIONS) throw new GameError('TOO_MANY_COUNTERS', { max: TRADE_VERSIONS });
    const give = normSide(action.give);
    const get = normSide(action.get);
    checkOffer(game, p, from, give, get);
    game.trade = { from: p.id, to: from.id, give, get, version: t.version + 1, back: t.back };
    log(game, { type: 'counter', playerId: p.id, to: from.id });
    return;
  }
  if (type === 'accept') {
    // Anything may have changed since the offer was made.
    checkOffer(game, from, p, t.give, t.get);
    const move = (a, b, side) => {
      a.cash -= side.cash;
      b.cash += side.cash;
      for (const i of side.lands) game.props[i].owner = b.id;
      a.jailCards = a.jailCards.filter((c) => !side.cards.includes(c));
      b.jailCards.push(...side.cards);
    };
    move(from, p, t.give);
    move(p, from, t.get);
    log(game, { type: 'traded', playerId: from.id, to: p.id, give: t.give, get: t.get });
    stat(game, from.id, 'trades');
    stat(game, p.id, 'trades');
  } else {
    game.refusals[`${from.id}>${p.id}`] = game.round;
    log(game, { type: 'refused', playerId: p.id, to: from.id });
  }
  game.trade = null;
  game.phase = t.back;
}

// ---------------------------------------------------------------------------
// Debts
// ---------------------------------------------------------------------------

/** Raises funds the plain way: lands outside whole districts first, then buildings, cheapest first. */
export function raiseFunds(game, p, amount) {
  while (p.cash < amount) {
    const mine = ownedBy(game, p.id);
    const loose = mine.filter((i) => !cannotMortgage(game, p.id, i) && !(groupOf(i) != null && ownsGroup(game, p.id, groupOf(i))));
    const sellable = mine.filter((i) => !cannotSell(game, p.id, i));
    const any = mine.filter((i) => !cannotMortgage(game, p.id, i));
    const cheapest = (list, key) => list.reduce((a, b) => (key(b) < key(a) ? b : a));
    if (loose.length) manage(game, p, 'mortgage', cheapest(loose, (i) => SPACES[i].price));
    else if (sellable.length) manage(game, p, 'sell', cheapest(sellable, houseCost));
    else if (any.length) manage(game, p, 'mortgage', cheapest(any, (i) => SPACES[i].price));
    else return false;
  }
  return true;
}

function settle(game, p, type) {
  if (game.phase !== 'debt') throw new GameError('WRONG_PHASE');
  const debt = game.debts[0];
  if (type === 'autoRaise') raiseFunds(game, p, debt.amount);
  if (type === 'bankrupt') {
    if (p.cash >= debt.amount) throw new GameError('CAN_PAY');
    goBankrupt(game, debt);
  } else if (p.cash >= debt.amount) {
    pay(game, debt);
  } else if (type === 'pay') {
    throw new GameError('NOT_ENOUGH_CASH');
  } else {
    goBankrupt(game, debt);
  }
  if (game.status === 'playing') settleDebt(game);
}

/** After a pause: the pawn arrives, or the card takes effect. */
export function advance(game, { now } = {}) {
  if (game.status !== 'playing') return;
  if (now != null) game.clock = now;
  if (game.phase === 'moving') land(game);
  else if (game.phase === 'card') applyCard(game);
  else return;
  game.undo = null;
  game.seq += 1;
}

/** A small deterministic rng, for automatic moves (they get no rng from the platform). */
const seeded = (seed) => () => { seed = (seed * 16807 + 11) % 2147483647; return seed / 2147483647; };

/**
 * Played for a player whose time ran out, or who is away: the shortest way on. A "normal"
 * robot decides the purchase and the bid; debts are settled the plain way.
 */
export function timeoutAction(game, playerId) {
  switch (game.phase) {
    case 'roll': return { type: 'roll' };
    case 'end': return { type: 'endTurn' };
    case 'trade': return { type: 'refuse' };
    case 'debt': return { type: 'autoRaise' };
    case 'buy': return { type: wantsToBuy(viewFor(game, playerId), 'normal') ? 'buy' : 'decline' };
    default: return decide(viewFor(game, playerId), 'normal', seeded(game.seq + 1));
  }
}

// ---------------------------------------------------------------------------
// View: the board is public. The order of the decks is not, nor the terms of a trade, which
// only its two players see.
// ---------------------------------------------------------------------------

export function viewFor(game, viewerId) {
  const t = game.trade;
  return {
    status: game.status,
    phase: game.phase,
    me: viewerId,
    startCash: game.startCash,
    limit: game.limit,
    dealt: game.dealt,
    potOption: game.potOption,
    botLevel: game.botLevel,
    players: game.players.map((p, seat) => ({
      id: p.id,
      isBot: p.isBot,
      seat,
      cash: p.cash,
      pos: p.pos,
      jailed: p.jailed,
      jailTries: p.jailTries,
      jailCards: [...p.jailCards],
      bankrupt: p.bankrupt,
      bankruptAt: p.bankruptAt,
    })),
    props: Object.fromEntries(Object.entries(game.props).map(([i, x]) => [i, { ...x }])),
    bank: { ...game.bank },
    decks: { signal: game.decks.signal.length, civic: game.decks.civic.length },
    pot: game.pot,
    turn: game.turn,
    round: game.round,
    startedAt: game.startedAt,
    dice: game.dice && [...game.dice],
    doubles: game.doubles,
    again: game.again,
    move: game.move && { ...game.move },
    undo: game.undo && { playerId: game.undo.playerId, type: game.undo.type, index: game.undo.index },
    drafting: game.drafting ?? null,
    card: game.card && { ...game.card },
    landing: game.landing && { ...game.landing },
    offer: game.offer,
    auction: game.auction && { ...game.auction, bidders: [...game.auction.bidders] },
    trade: t && (viewerId === t.from || viewerId === t.to
      ? structuredClone(t)
      : { from: t.from, to: t.to, version: t.version, back: t.back }),
    tradeCount: { ...game.tradeCount },
    refusals: { ...game.refusals },
    debts: game.debts.map((d) => ({ ...d })),
    worthHistory: game.worthHistory.map((r) => ({ ...r })),
    stats: structuredClone(game.stats ?? {}),
    log: game.log.map((e) => ({ ...e })),
    seq: game.seq,
    winnerId: game.winnerId,
    results: game.results,
  };
}

export { groupBuildings };
