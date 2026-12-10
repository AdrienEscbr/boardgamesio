// RepudIO: a liar's dice game (Perudo family). 2 to 6 players, 5 dice each, rolled under a cup.
// In turn, each player raises the bid on the whole table ("at least 7 fours") or doubts it
// ("Dudo!"): the dice are revealed and whoever was wrong loses a die. The last player with
// dice wins. Pure apart from the injected rng; the state is mutated in place and a refused
// action changes nothing.
//
// Phases:
//   'bid'     turns, clockwise among the players still in: `bid`, `dudo` or `calza`
//   'reveal'  the cups are lifted: everyone sees the dice and who lost; everyone `ready`
//             (or the platform's pause runs out: `advance`)
//   'over'    the game is finished
//
// Ones ("pacos") are wild: they count for any face bid, except in a palifico round. A bid
// on pacos may halve the count (rounded up); back from pacos it must double it, plus one.
//
// Options:
//   `calza`     on their turn, a player may claim the bid is exactly right: right, they win
//               back a die (never above 5); wrong, they lose one
//   `palifico`  the first time a player falls to one die, the next round is a palifico:
//               pacos are not wild, the opener may bid any face (pacos too) and the face
//               then stays fixed; only the count goes up

import { decide } from './bot.js';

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
export const START_DICE = 5;
export const FACES = [1, 2, 3, 4, 5, 6];
export const PACO = 1;
export const BOT_LEVELS = ['easy', 'normal', 'hard'];
const LOG_SIZE = 40;

const seatOf = (game, id) => game.players.findIndex((p) => p.id === id);
const playerOf = (game, id) => game.players[seatOf(game, id)];
const alive = (game) => game.players.filter((p) => !p.out);
export const totalDice = (game) => game.players.reduce((s, p) => s + p.dice.length, 0);

/** The next seat still in the game, after `seat` (or `seat` itself with `inclusive`). */
function nextAlive(game, seat, { inclusive = false } = {}) {
  const n = game.players.length;
  for (let i = inclusive ? 0 : 1; i <= n; i++) {
    const s = (seat + i) % n;
    if (!game.players[s].out) return s;
  }
  return -1;
}

function log(game, event) {
  game.eventId += 1;
  game.log.push({ id: game.eventId, round: game.round, ...event });
  if (game.log.length > LOG_SIZE) game.log.shift();
}

export const rollDie = (rng) => 1 + Math.floor(rng() * 6);

/** How many dice on the table show `face`, pacos included when they are wild. */
export function countFace(diceLists, face, { wild = true } = {}) {
  let n = 0;
  for (const dice of diceLists) for (const d of dice) if (d === face || (wild && face !== PACO && d === PACO)) n += 1;
  return n;
}

/**
 * Whether `next` may follow `prev` (null = the opening bid), given the total of dice in play.
 * Returns null when it may, otherwise an error code.
 */
export function bidError(prev, next, { total, palifico = false } = {}) {
  const { count, face } = next ?? {};
  if (!Number.isInteger(count) || !FACES.includes(face)) return 'INVALID_BID';
  if (count < 1 || count > total) return 'INVALID_BID';
  if (palifico) {
    if (!prev) return null; // the opener chooses any face, pacos included
    if (face !== prev.face) return 'PALIFICO_FACE';
    return count > prev.count ? null : 'BID_TOO_LOW';
  }
  if (!prev) return face === PACO ? 'NO_PACO_OPENING' : null;
  if (prev.face !== PACO && face !== PACO) {
    return count > prev.count || (count === prev.count && face > prev.face) ? null : 'BID_TOO_LOW';
  }
  if (prev.face !== PACO && face === PACO) return count >= Math.ceil(prev.count / 2) ? null : 'BID_TOO_LOW';
  if (prev.face === PACO && face === PACO) return count > prev.count ? null : 'BID_TOO_LOW';
  return count >= prev.count * 2 + 1 ? null : 'BID_TOO_LOW'; // back from pacos
}

/** The lowest legal count for `face` after `prev` (null when no count is legal). */
export function minCount(prev, face, { total, palifico = false } = {}) {
  for (let c = 1; c <= total; c++) if (!bidError(prev, { count: c, face }, { total, palifico })) return c;
  return null;
}

// ---------------------------------------------------------------------------

/**
 * @param {{ playerIds: string[], botIds?: string[], settings?: { calza?: boolean, palifico?: boolean, botLevel?: string }, rng?: () => number }} opts
 */
export function createGame({ playerIds, botIds = [], settings = {}, rng = Math.random }) {
  const n = playerIds.length;
  if (n < MIN_PLAYERS || n > MAX_PLAYERS) throw new GameError('PLAYER_COUNT', { min: MIN_PLAYERS, max: MAX_PLAYERS });
  const game = {
    status: 'playing',
    phase: 'bid',
    calza: settings.calza !== false,
    palificoRule: settings.palifico !== false,
    botLevel: BOT_LEVELS.includes(settings.botLevel) ? settings.botLevel : 'normal',
    players: playerIds.map((id) => ({ id, isBot: botIds.includes(id), dice: [], out: false, ready: false, hadPalifico: false })),
    round: 0,
    starterSeat: Math.floor(rng() * n), // opens the first round; then the last loser opens
    turnSeat: -1,
    turn: null,
    turnNumber: 0,
    palifico: false, // this round is a palifico
    bid: null, // { count, face, playerId }: the bid to beat
    bids: [], // this round's bids, oldest first
    log: [],
    eventId: 0,
    roundResult: null,
    history: [], // past round results, without the dice
    eliminated: [], // ids, in the order they went out
    seq: 0,
    winnerId: null,
    results: null,
  };
  for (const p of game.players) p.dice = Array(START_DICE).fill(0);
  startRound(game, rng);
  return game;
}

function startRound(game, rng) {
  game.round += 1;
  game.phase = 'bid';
  for (const p of game.players) {
    p.dice = p.dice.map(() => rollDie(rng)).sort((a, b) => a - b);
    p.ready = false;
  }
  game.bid = null;
  game.bids = [];
  game.roundResult = null;
  game.rolling = true; // the platform shows the cups shaking before the first bid
  const seat = nextAlive(game, game.starterSeat, { inclusive: true });
  log(game, { type: 'roll', palifico: game.palifico, starter: game.players[seat].id });
  startTurn(game, seat);
}

function startTurn(game, seat) {
  game.turnSeat = seat;
  game.turn = game.players[seat].id;
  game.turnNumber += 1;
}

/** `p` loses a die; returns whether that sets up a palifico round. */
function loseDie(game, p) {
  p.dice.pop();
  if (!p.dice.length) {
    p.out = true;
    game.eliminated.push(p.id);
    log(game, { type: 'out', playerId: p.id });
    return false;
  }
  if (p.dice.length === 1 && game.palificoRule && !p.hadPalifico && alive(game).length > 2) {
    p.hadPalifico = true;
    return true;
  }
  return false;
}

/** The cups are lifted after a `dudo` or a `calza` by `caller`. */
function reveal(game, caller, kind) {
  const bid = game.bid;
  const wild = !game.palifico;
  const actual = countFace(game.players.map((p) => p.dice), bid.face, { wild });
  const bidder = playerOf(game, bid.playerId);
  const dice = Object.fromEntries(game.players.map((p) => [p.id, [...p.dice]]));
  let loserId = null;
  let winnerId = null; // calza: the caller won a die back
  let next; // opens the next round
  let palifico = false;

  if (kind === 'dudo') {
    const loser = actual < bid.count ? bidder : caller;
    loserId = loser.id;
    palifico = loseDie(game, loser);
    next = seatOf(game, loser.id);
  } else if (actual === bid.count) {
    winnerId = caller.id;
    if (caller.dice.length < START_DICE) caller.dice.push(0);
    next = seatOf(game, caller.id);
  } else {
    loserId = caller.id;
    palifico = loseDie(game, caller);
    next = seatOf(game, caller.id);
  }
  const eliminatedId = loserId && playerOf(game, loserId).out ? loserId : null;
  game.starterSeat = nextAlive(game, next, { inclusive: true });
  game.roundResult = {
    round: game.round,
    kind,
    callerId: caller.id,
    bid: { ...bid },
    actual,
    wild,
    palifico: game.palifico,
    loserId,
    winnerId,
    eliminatedId,
    nextPalifico: palifico,
    dice,
  };
  const { dice: _, ...summary } = game.roundResult;
  game.history.push(summary);
  game.palifico = palifico;
  game.phase = 'reveal';
  game.turn = null;
  game.turnSeat = -1;
  game.rolling = false;
  for (const p of game.players) p.ready = p.isBot || p.out;
  log(game, { type: kind, playerId: caller.id, bid: { ...bid }, actual, loserId, winnerId });
}

function afterReveal(game, rng) {
  const left = alive(game);
  if (left.length <= 1) finish(game, left[0]);
  else startRound(game, rng);
}

function finish(game, winner) {
  game.status = 'finished';
  game.phase = 'over';
  game.turn = null;
  game.winnerId = winner.id;
  // The winner, then the others from the last out to the first out.
  const order = [winner.id, ...[...game.eliminated].reverse()];
  const ranking = order.map((playerId, i) => ({ playerId, rank: i + 1, dice: playerOf(game, playerId).dice.length }));
  game.results = { winnerId: winner.id, rounds: game.round, ranking };
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

/**
 * Actions, `{ type, ... }`:
 *   bid { count, face }   my turn: raise the bid
 *   dudo                  my turn: doubt the bid in place
 *   calza                 my turn (option): claim the bid is exactly right
 *   ready                 reveal: go on to the next round
 */
export function act(game, playerId, action, { rng = Math.random } = {}) {
  if (game.status !== 'playing') throw new GameError('GAME_OVER');
  const p = playerOf(game, playerId);
  if (!p) throw new GameError('NOT_IN_GAME');
  const type = action?.type;

  if (type === 'ready') {
    if (game.phase !== 'reveal') throw new GameError('WRONG_PHASE');
    p.ready = true;
    if (game.players.every((x) => x.ready)) afterReveal(game, rng);
    game.seq += 1;
    return null;
  }
  if (game.phase !== 'bid') throw new GameError('WRONG_PHASE');
  if (game.turn !== playerId) throw new GameError('NOT_YOUR_TURN');

  switch (type) {
    case 'bid': {
      const next = { count: action.count, face: action.face };
      const err = bidError(game.bid, next, { total: totalDice(game), palifico: game.palifico });
      if (err) throw new GameError(err, { count: next.count, face: next.face });
      game.bid = { ...next, playerId };
      game.bids.push(game.bid);
      game.rolling = false;
      log(game, { type: 'bid', playerId, count: next.count, face: next.face });
      startTurn(game, nextAlive(game, game.turnSeat));
      break;
    }
    case 'dudo':
      if (!game.bid) throw new GameError('NO_BID');
      reveal(game, p, 'dudo');
      break;
    case 'calza':
      if (!game.calza) throw new GameError('NO_CALZA');
      if (!game.bid) throw new GameError('NO_BID');
      reveal(game, p, 'calza');
      break;
    default:
      throw new GameError('INVALID_ACTION');
  }
  game.seq += 1;
  return null;
}

/** After a pause: the next round (or the end of the game) once the dice were shown. */
export function advance(game, { rng = Math.random } = {}) {
  if (game.status !== 'playing' || game.phase !== 'reveal') return;
  afterReveal(game, rng);
  game.seq += 1;
}

/** A small deterministic rng, for automatic moves (they get no rng from the platform). */
const seeded = (seed) => () => { seed = (seed * 16807 + 11) % 2147483647; return seed / 2147483647; };

/** Played for a player whose time ran out, or who is away: a "normal" robot plays for them. */
export function timeoutAction(game, playerId) {
  if (game.phase === 'reveal') return { type: 'ready' };
  return decide(viewFor(game, playerId), 'normal', seeded(game.seq + 1));
}

// ---------------------------------------------------------------------------
// View: everyone sees the bids and how many dice each player has; only their own dice,
// until the cups are lifted.
// ---------------------------------------------------------------------------

export function viewFor(game, viewerId) {
  const me = playerOf(game, viewerId);
  const shown = game.roundResult?.dice;
  return {
    status: game.status,
    phase: game.phase,
    me: viewerId,
    mySeat: seatOf(game, viewerId),
    round: game.round,
    calza: game.calza,
    palificoRule: game.palificoRule,
    palifico: game.palifico,
    botLevel: game.botLevel,
    rolling: !!game.rolling,
    turn: game.turn,
    turnSeat: game.turnSeat,
    turnNumber: game.turnNumber,
    totalDice: totalDice(game),
    bid: game.bid ? { ...game.bid } : null,
    bids: game.bids.map((b) => ({ ...b })),
    // Under my cup: during the reveal, the dice just shown (a die won back is rolled later).
    dice: !me ? [] : shown && game.phase !== 'bid' ? [...shown[viewerId]] : [...me.dice],
    players: game.players.map((p, seat) => ({
      id: p.id,
      isBot: p.isBot,
      seat,
      diceCount: p.dice.length,
      out: p.out,
      ready: p.ready,
      hadPalifico: p.hadPalifico,
    })),
    log: game.log.map((e) => ({ ...e })),
    // The dice of the round just played, shown to everyone once the cups are lifted.
    roundResult: game.roundResult && game.phase !== 'bid'
      ? { ...game.roundResult, dice: Object.fromEntries(Object.entries(shown).map(([id, d]) => [id, [...d]])) }
      : null,
    lastResult: game.history.at(-1) ?? null,
    history: game.history.map((h) => ({ ...h })),
    seq: game.seq,
    winnerId: game.winnerId,
    results: game.results,
  };
}
