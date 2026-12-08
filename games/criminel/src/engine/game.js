// CriminelIO: a whodunit on a space station. 3 to 6 players. A suspect, a weapon and a module
// are hidden in the secret file; the other cards are dealt. Players walk the station, make
// hypotheses in the modules they enter and see which player refutes them; an accusation, made
// from the central core only, wins or eliminates. Pure apart from the injected rng; the state
// is mutated in place and a refused action changes nothing.
//
// Steps of a turn (`game.step`):
//   'start'    roll the die, take a tube (corner module), make a hypothesis (pulled into a
//              module since my last turn) or accuse (in the core)
//   'move'     the die is rolled: move to one of `game.reach` (or stay: `pass`)
//   'suggest'  I just entered a module: make a hypothesis there, or `pass`
//   'accuse'   I just entered the core: accuse, or `pass`
//   'refute'   a hypothesis waits for `game.query.responder` to show one of the cards
//
// After a hypothesis is answered, or a wrong accusation, `game.beat` tells the platform to pause
// so the whole table can follow it (see the plugin); the engine itself does not wait.
//
// Between two turns the table takes notes: `game.waiting` holds until every human player has
// sent `continue` (or asked to go on by themselves with `autoNext`). Robots never hold it.
//
// Everyone starts in the core. Players eliminated by a wrong accusation play no more but still
// refute; when only one player is left, they win.

import { ALL_CARDS, ROOMS, SUSPECTS, WEAPONS, shuffle } from './cards.js';
import { CORE, DIE_SIDES, TUBES, isArea, reachable } from './board.js';
import { decide } from './bot.js';

export class GameError extends Error {
  constructor(code, details) {
    super(code);
    this.name = 'GameError';
    this.code = code;
    if (details !== undefined) this.details = details;
  }
}

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 6;
export const BOT_LEVELS = ['easy', 'normal', 'hard'];
/** A safety net: a game this long ends without a winner. */
export const MAX_TURNS = 800;
const LOG_SIZE = 30;

const seatOf = (game, id) => game.players.findIndex((p) => p.id === id);
const playerOf = (game, id) => game.players[seatOf(game, id)];
const active = (game) => game.players.filter((p) => !p.eliminated);
const isModule = (pos) => ROOMS.includes(pos);
const posOf = (game, p) => game.pawns[p.suspect];

function log(game, event) {
  game.eventId += 1;
  game.log.push({ id: game.eventId, turn: game.turnNumber, ...event });
  if (game.log.length > LOG_SIZE) game.log.shift();
}

/** Corridor cells holding another player's pawn: nobody walks through them. */
function blockedFor(game, p) {
  const out = new Set();
  for (const q of game.players) {
    const pos = posOf(game, q);
    if (q !== p && !q.eliminated && !isArea(pos)) out.add(pos);
  }
  return out;
}

// ---------------------------------------------------------------------------

/**
 * @param {{ playerIds: string[], botIds?: string[], settings?: { botLevel?: string }, rng?: () => number }} opts
 */
export function createGame({ playerIds, botIds = [], settings = {}, rng = Math.random }) {
  const n = playerIds.length;
  if (n < MIN_PLAYERS || n > MAX_PLAYERS) throw new GameError('PLAYER_COUNT', { min: MIN_PLAYERS, max: MAX_PLAYERS });
  const pick = (list) => list[Math.floor(rng() * list.length)];
  const solution = { suspect: pick(SUSPECTS), weapon: pick(WEAPONS), room: pick(ROOMS) };
  const secret = Object.values(solution);
  const rest = shuffle(ALL_CARDS.filter((c) => !secret.includes(c)), rng);
  // Cards that do not share out evenly are shown to everyone.
  const publicCards = rest.splice(0, rest.length % n);
  const roles = shuffle(SUSPECTS, rng);
  const players = playerIds.map((id, seat) => ({
    id,
    isBot: botIds.includes(id),
    suspect: roles[seat],
    hand: rest.filter((_, i) => i % n === seat),
    eliminated: false,
    pulled: false, // brought into a module by someone's hypothesis since their last turn
  }));
  const rooms = shuffle(ROOMS, rng);
  const game = {
    status: 'playing',
    botLevel: BOT_LEVELS.includes(settings.botLevel) ? settings.botLevel : 'normal',
    players,
    solution,
    publicCards,
    pawns: Object.fromEntries(SUSPECTS.map((s) => [s, CORE])),
    weapons: Object.fromEntries(WEAPONS.map((w, i) => [w, rooms[i]])),
    turnSeat: -1,
    turn: null,
    step: null,
    turnNumber: 0,
    die: null,
    reach: null, // { cells: { [cell]: path }, areas: { [id]: path } } after the roll
    query: null, // the hypothesis being refuted
    beat: null, // { kind: 'answers', passes, refuted } | { kind: 'accuse' | 'solved' }: a moment to watch
    waiting: null, // { ready: [ids] } between two turns, until every human is ready
    autoNext: {}, // { [id]: true } for players who never hold the table
    suggestions: [], // every hypothesis: { id, by, suspect, weapon, room, passes, refuter, card }
    accusations: [], // { by, suspect, weapon, room, correct }
    log: [],
    eventId: 0,
    seq: 0,
    winnerId: null,
    results: null,
  };
  startTurn(game, Math.floor(rng() * n));
  return game;
}

function startTurn(game, seat) {
  const n = game.players.length;
  let s = seat;
  while (game.players[s].eliminated) s = (s + 1) % n;
  Object.assign(game, { turnSeat: s, turn: game.players[s].id, step: 'start', die: null, reach: null, query: null });
  game.turnNumber += 1;
  if (game.turnNumber > MAX_TURNS) finish(game, null);
}

function endTurn(game) {
  const p = game.players[game.turnSeat];
  p.pulled = false;
  startTurn(game, (game.turnSeat + 1) % game.players.length);
  if (game.status === 'playing') {
    game.waiting = { ready: [] };
    settleWait(game);
  }
}

/** The human players the table still waits for before the next turn. */
export function waitingFor(game) {
  if (!game.waiting) return [];
  return game.players.filter((p) => !p.isBot && !game.autoNext[p.id] && !game.waiting.ready.includes(p.id)).map((p) => p.id);
}

function settleWait(game) {
  if (game.waiting && waitingFor(game).length === 0) game.waiting = null;
}

/** The pause between two turns is over (everyone is ready, or the platform stops waiting). */
export function endWait(game) {
  game.waiting = null;
}

function finish(game, winner) {
  Object.assign(game, { status: 'finished', step: null, turn: null, die: null, reach: null, query: null });
  game.winnerId = winner?.id ?? null;
  const ranking = game.players.map((p) => ({
    playerId: p.id,
    rank: p === winner ? 1 : 2,
    eliminated: p.eliminated,
  })).sort((a, b) => a.rank - b.rank);
  game.results = { winnerId: game.winnerId, solution: { ...game.solution }, turns: game.turnNumber, ranking };
  log(game, { type: 'end', playerId: game.winnerId });
}

/** What the player whose turn it is may do at the 'start' step. */
export function startOptions(game, p) {
  const pos = posOf(game, p);
  return {
    roll: true,
    tube: TUBES[pos] ?? null,
    suggest: p.pulled && isModule(pos),
    accuse: pos === CORE,
  };
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

/**
 * Actions, `{ type, ... }`:
 *   roll                          'start': roll the die
 *   tube                          'start', in a corner module: go to the opposite corner
 *   move { to }                   'move': a corridor cell (number) or an area id of `reach`
 *   suggest { suspect, weapon }   'suggest' (or 'start' when pulled into a module): the
 *                                 hypothesis names the module I am in
 *   accuse { suspect, weapon, room }   in the core, at 'start' or 'accuse'
 *   show { card }                 'refute', the responder: the card shown to the asker
 *   pass                          'move': stay where I am (in a module, I may then make a
 *                                 hypothesis there; in the core, accuse); 'suggest', 'accuse':
 *                                 end the turn
 *   continue                      anyone, between two turns: I have taken my notes
 *   autoNext { on }               anyone, any time: do not wait for me between turns
 */
export function act(game, playerId, action, { rng = Math.random } = {}) {
  if (game.status !== 'playing') throw new GameError('GAME_OVER');
  const p = playerOf(game, playerId);
  if (!p) throw new GameError('NOT_IN_GAME');
  const type = action?.type;

  if (type === 'autoNext') {
    if (action.on) game.autoNext[playerId] = true;
    else delete game.autoNext[playerId];
    settleWait(game); // no new decision: `seq` (and the clocks) stay
    return null;
  }
  if (type === 'continue') {
    if (!game.waiting) throw new GameError('WRONG_STEP');
    if (!game.waiting.ready.includes(playerId)) game.waiting.ready.push(playerId);
    settleWait(game); // no new decision: `seq` (and the clocks) stay
    return null;
  }
  if (game.waiting) throw new GameError('WAIT');

  if (type === 'show') {
    show(game, p, action.card);
    game.seq += 1;
    return null;
  }
  if (game.turn !== playerId) throw new GameError('NOT_YOUR_TURN');
  if (game.step === 'refute') throw new GameError('WAIT_REFUTE');
  switch (type) {
    case 'roll': roll(game, p, rng); break;
    case 'tube': tube(game, p); break;
    case 'move': move(game, p, action.to); break;
    case 'suggest': suggest(game, p, action); break;
    case 'accuse': accuse(game, p, action); break;
    case 'pass': {
      if (!['move', 'suggest', 'accuse'].includes(game.step)) throw new GameError('WRONG_STEP');
      if (game.step === 'move') stay(game, p);
      else {
        log(game, { type: 'pass', playerId });
        endTurn(game);
      }
      break;
    }
    default:
      throw new GameError('INVALID_ACTION');
  }
  game.seq += 1;
  return null;
}

function roll(game, p, rng) {
  if (game.step !== 'start') throw new GameError('WRONG_STEP');
  const die = 1 + Math.floor(rng() * DIE_SIDES);
  const { cells, areas } = reachable(posOf(game, p), die, blockedFor(game, p));
  game.die = die;
  log(game, { type: 'roll', playerId: p.id, die });
  if (!cells.size && !areas.size) {
    log(game, { type: 'stuck', playerId: p.id });
    afterStaying(game, p);
    return;
  }
  game.reach = { cells: Object.fromEntries(cells), areas: Object.fromEntries(areas) };
  game.step = 'move';
}

/** Not moving after the roll: in a module, a hypothesis there is still possible. */
function stay(game, p) {
  game.reach = null;
  log(game, { type: 'stay', playerId: p.id, at: posOf(game, p) });
  afterStaying(game, p);
}

function afterStaying(game, p) {
  const at = posOf(game, p);
  game.reach = null;
  if (isModule(at)) game.step = 'suggest';
  else if (at === CORE) game.step = 'accuse';
  else endTurn(game);
}

function tube(game, p) {
  const to = TUBES[posOf(game, p)];
  if (game.step !== 'start' || !to) throw new GameError('NO_TUBE');
  const from = posOf(game, p);
  game.pawns[p.suspect] = to;
  log(game, { type: 'tube', playerId: p.id, from, to });
  game.step = 'suggest';
}

function move(game, p, to) {
  if (game.step !== 'move') throw new GameError('WRONG_STEP');
  const options = typeof to === 'number' ? game.reach.cells : typeof to === 'string' ? game.reach.areas : null;
  if (!options || !Object.hasOwn(options, String(to))) throw new GameError('UNREACHABLE', { to });
  const path = options[String(to)];
  const from = posOf(game, p);
  game.pawns[p.suspect] = to;
  game.reach = null;
  log(game, { type: 'move', playerId: p.id, from, to, path });
  if (isModule(to)) game.step = 'suggest';
  else if (to === CORE) game.step = 'accuse';
  else endTurn(game);
}

function suggest(game, p, { suspect, weapon }) {
  const room = posOf(game, p);
  const allowed = game.step === 'suggest' || (game.step === 'start' && p.pulled && isModule(room));
  if (!allowed || !isModule(room)) throw new GameError('CANNOT_SUGGEST');
  if (!SUSPECTS.includes(suspect) || !WEAPONS.includes(weapon)) throw new GameError('INVALID_CARDS');
  // The suspect and the weapon named are brought into the module.
  const target = game.players.find((q) => q.suspect === suspect);
  if (game.pawns[suspect] !== room) {
    game.pawns[suspect] = room;
    if (target && target !== p) target.pulled = true;
  }
  game.weapons[weapon] = room;
  p.pulled = false;
  const s = { id: game.suggestions.length + 1, turn: game.turnNumber, by: p.id, suspect, weapon, room, passes: [], refuter: null, card: null };
  game.suggestions.push(s);
  log(game, { type: 'suggest', playerId: p.id, suspect, weapon, room });
  game.query = { id: s.id, by: p.id, suspect, weapon, room, responder: null };
  ask(game, game.turnSeat);
}

/** The players after `fromSeat`, in turn, are asked until one can refute. */
function ask(game, fromSeat) {
  const q = game.query;
  const s = game.suggestions.at(-1);
  const n = game.players.length;
  const cards = [q.suspect, q.weapon, q.room];
  for (let i = 1; i < n; i++) {
    const seat = (fromSeat + i) % n;
    const other = game.players[seat];
    if (other.id === q.by) break;
    const matching = other.hand.filter((c) => cards.includes(c));
    if (!matching.length) {
      s.passes.push(other.id);
      log(game, { type: 'noCard', playerId: other.id, suggestion: s.id });
      continue;
    }
    // Only one card to show: no choice to make, it is shown at once.
    if (matching.length === 1) return reveal(game, other, matching[0]);
    q.responder = other.id;
    game.step = 'refute';
    return;
  }
  log(game, { type: 'unrefuted', playerId: q.by, suggestion: s.id });
  game.beat = { kind: 'answers', passes: s.passes.length, refuted: false };
  endTurn(game);
}

function show(game, p, card) {
  if (game.step !== 'refute' || game.query?.responder !== p.id) throw new GameError('NOT_YOUR_TURN');
  const q = game.query;
  if (![q.suspect, q.weapon, q.room].includes(card) || !p.hand.includes(card)) throw new GameError('CANNOT_SHOW', { card });
  reveal(game, p, card);
}

function reveal(game, p, card) {
  const s = game.suggestions.at(-1);
  s.refuter = p.id;
  s.card = card;
  log(game, { type: 'show', playerId: p.id, to: s.by, suggestion: s.id, card });
  game.beat = { kind: 'answers', passes: s.passes.length, refuted: true };
  endTurn(game);
}

function accuse(game, p, { suspect, weapon, room }) {
  if (posOf(game, p) !== CORE || !['start', 'accuse'].includes(game.step)) throw new GameError('CANNOT_ACCUSE');
  if (!SUSPECTS.includes(suspect) || !WEAPONS.includes(weapon) || !ROOMS.includes(room)) throw new GameError('INVALID_CARDS');
  const { solution } = game;
  const correct = suspect === solution.suspect && weapon === solution.weapon && room === solution.room;
  game.accusations.push({ by: p.id, turn: game.turnNumber, suspect, weapon, room, correct });
  log(game, { type: 'accuse', playerId: p.id, suspect, weapon, room, correct });
  if (correct) {
    game.beat = { kind: 'solved' }; // the table watches the file open before the results
    return finish(game, p);
  }
  p.eliminated = true;
  game.beat = { kind: 'accuse' };
  const left = active(game);
  if (left.length === 1) return finish(game, left[0]);
  endTurn(game);
}

/** A small deterministic rng, for automatic moves (they get no rng from the platform). */
const seeded = (seed) => () => { seed = (seed * 16807 + 11) % 2147483647; return seed / 2147483647; };

/** Played for a player whose time ran out, or who is away: a "normal" robot plays for them. */
export function timeoutAction(game, playerId) {
  return decide(viewFor(game, playerId), 'normal', seeded(game.seq + 1));
}

// ---------------------------------------------------------------------------
// View: the board and every hypothesis are public; a hand, and the card shown in answer to a
// hypothesis, only to those who hold or receive it. The file is open to the eliminated (they
// looked into it) and at the end.
// ---------------------------------------------------------------------------

export function viewFor(game, viewerId) {
  const me = playerOf(game, viewerId);
  const over = game.status === 'finished';
  const mine = game.turn === viewerId;
  const seesCard = (s) => s.by === viewerId || s.refuter === viewerId || over;
  return {
    status: game.status,
    me: viewerId,
    mySeat: seatOf(game, viewerId),
    botLevel: game.botLevel,
    turn: game.turn,
    turnSeat: game.turnSeat,
    turnNumber: game.turnNumber,
    step: game.step,
    die: game.die,
    reach: mine && game.reach ? game.reach : null,
    options: mine && game.step === 'start' ? startOptions(game, me) : null,
    query: game.query && {
      ...game.query,
      ...(game.query.responder === viewerId
        ? { matching: me.hand.filter((c) => [game.query.suspect, game.query.weapon, game.query.room].includes(c)) }
        : {}),
    },
    hand: me ? [...me.hand] : [],
    publicCards: [...game.publicCards],
    pawns: { ...game.pawns },
    weapons: { ...game.weapons },
    players: game.players.map((p, seat) => ({
      id: p.id,
      isBot: p.isBot,
      seat,
      suspect: p.suspect,
      count: p.hand.length,
      eliminated: p.eliminated,
      pulled: p.pulled,
      ...(over && p !== me ? { hand: [...p.hand] } : {}),
    })),
    suggestions: game.suggestions.map((s) => (seesCard(s) ? { ...s, passes: [...s.passes] } : { ...s, passes: [...s.passes], card: null })),
    accusations: game.accusations.map((a) => ({ ...a })),
    log: game.log.map((e) => {
      if (e.type !== 'show') return { ...e };
      return e.playerId === viewerId || e.to === viewerId || over ? { ...e } : { ...e, card: null };
    }),
    solution: over || me?.eliminated ? { ...game.solution } : null,
    waiting: game.waiting ? { ready: [...game.waiting.ready], for: waitingFor(game) } : null,
    autoNext: !!game.autoNext[viewerId],
    seq: game.seq,
    winnerId: game.winnerId,
    results: game.results,
  };
}

