// PresidIO: the French shedding game « Président ». 3 to 8 players, a set number of rounds:
// the first to get rid of their cards becomes Président, the last one Trou. Pure apart from
// the injected rng; the state is mutated in place and a refused action changes nothing.
//
// Phases:
//   'deal'      the cards are dealt (a pause: `advance`)
//   'exchange'  from the second round: the Trou's two best cards went to the Président and the
//               Vice-trou's best one to the Vice-président; both give back cards of their choice,
//               in any order
//   'play'      turns, clockwise. The leader lays 1 to 4 cards of one rank; the others lay as
//               many of the same rank or higher, or pass, which is final for the trick
//   'sweep'     the trick is over and stays on the table for a moment (a pause: `advance`)
//   'reveal'    the round is over: titles and points; everyone `ready` (or `advance`)
//   'over'      the game is finished
//
// Options: `skipEqual` (laying the same rank makes the next player lose their turn, unless they
// lay that rank too, see `afterLay`), `twoCloses`
// (a two ends the trick at once), `fourCloses` (so do the four cards of a rank, gathered in a
// trick played by one or by two), `noTwoFinish` (finishing on a two puts the player last).

import { OPENER, TWO, createDeck, rankOf, shuffle, sortHand } from './cards.js';
import { afterLay, canAnswer, closing, exchangesFor, finalOrder, leaderFrom, nextSeat, pointsFor, roleOf, sameAfter } from './rules.js';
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
export const MAX_PLAYERS = 8;
export const ROUNDS = [3, 5, 10];
export const BOT_LEVELS = ['easy', 'normal', 'hard'];
const LOG_SIZE = 40;

const seatOf = (game, id) => game.players.findIndex((p) => p.id === id);
const playerOf = (game, id) => game.players[seatOf(game, id)];
/** Who may still answer in this trick, by seat. */
const liveSeats = (game) => game.players.map((p) => p.hand.length > 0 && !p.passed);
/**
 * What the next cards must beat, or null when leading: `{ rank, size, same, exact? }`, `same`
 * being how many cards of that rank the trick holds, `exact` that only that rank may be laid.
 */
function toBeat(game) {
  const beat = game.trick.reduce((b, { rank, cards }) => (
    { rank, size: cards.length, same: sameAfter(rank, cards.length, b) }), null);
  return beat && game.exact ? { ...beat, exact: true } : beat;
}

function log(game, event) {
  game.eventId += 1;
  game.log.push({ id: game.eventId, round: game.round, ...event });
  if (game.log.length > LOG_SIZE) game.log.shift();
}

// ---------------------------------------------------------------------------

/**
 * @param {{ playerIds: string[], botIds?: string[], settings?: { rounds?: number, botLevel?: string, skipEqual?: boolean, twoCloses?: boolean, fourCloses?: boolean, noTwoFinish?: boolean }, rng?: () => number }} opts
 */
export function createGame({ playerIds, botIds = [], settings = {}, rng = Math.random }) {
  const n = playerIds.length;
  if (n < MIN_PLAYERS || n > MAX_PLAYERS) throw new GameError('PLAYER_COUNT', { min: MIN_PLAYERS, max: MAX_PLAYERS });
  const game = {
    status: 'playing',
    phase: 'deal',
    rounds: ROUNDS.includes(settings.rounds) ? settings.rounds : 5,
    botLevel: BOT_LEVELS.includes(settings.botLevel) ? settings.botLevel : 'normal',
    skipEqual: settings.skipEqual === true,
    twoCloses: settings.twoCloses === true,
    fourCloses: settings.fourCloses === true,
    noTwoFinish: settings.noTwoFinish === true,
    players: playerIds.map((id) => ({
      id, isBot: botIds.includes(id), hand: [], passed: false, role: null, total: 0, presidencies: 0, ready: false,
    })),
    round: 0,
    firstDealt: Math.floor(rng() * n), // the seat that receives the first card of the first round
    order: null, // ids, best to last, of the previous round
    exchange: [], // { from, to, count, received, given }: `from` got `received`, gives `given` back
    trick: [], // { playerId, cards, rank } laid on the table, first to last
    trickNumber: 0,
    exact: false, // the player to move may only lay the same rank, or lose their turn (`skipEqual`)
    closedBy: null, // 'two' or 'four' when a rule ended the trick being swept
    played: [], // every card laid this round, public
    finished: [], // ids who finished, in order
    faults: [], // ids who finished on a two, in order (`noTwoFinish`)
    turn: null,
    log: [],
    eventId: 0,
    roundResult: null,
    history: [], // { round, order, roles, points, faults, hands }
    seq: 0,
    winnerId: null,
    results: null,
  };
  startRound(game, rng);
  return game;
}

function startRound(game, rng) {
  game.round += 1;
  const n = game.players.length;
  // When 52 does not divide evenly, the best ranked of the previous round get the extra cards.
  const seats = game.order
    ? game.order.map((id) => seatOf(game, id))
    : game.players.map((_, i) => (game.firstDealt + i) % n);
  for (const p of game.players) Object.assign(p, { hand: [], passed: false, ready: false });
  shuffle(createDeck(), rng).forEach((c, i) => game.players[seats[i % n]].hand.push(c));
  for (const p of game.players) p.hand = sortHand(p.hand);
  Object.assign(game, {
    phase: 'deal', turn: null, exchange: [], trick: [], trickNumber: 0, exact: false, closedBy: null, played: [], finished: [], faults: [], roundResult: null,
  });
  log(game, { type: 'deal' });
}

/** The cards are dealt: the exchange (the best cards go up by themselves), or the first trick. */
function afterDeal(game) {
  if (!game.order) {
    startTrick(game, game.players.find((p) => p.hand.includes(OPENER)).id);
    return;
  }
  game.phase = 'exchange';
  for (const [top, bottom, count] of exchangesFor(game.players.length)) {
    const from = playerOf(game, game.order[top]);
    const to = playerOf(game, game.order[bottom]);
    const received = to.hand.splice(-count);
    from.hand = sortHand([...from.hand, ...received]);
    game.exchange.push({ from: from.id, to: to.id, count, received, given: null });
    log(game, { type: 'tribute', playerId: to.id, target: from.id, count, secret: received });
  }
}

function startTrick(game, leaderId) {
  game.phase = 'play';
  game.trick = [];
  game.exact = false;
  game.closedBy = null;
  game.trickNumber += 1;
  for (const p of game.players) p.passed = false;
  game.turn = leaderId;
}

function closeTrick(game, why = null) {
  game.closedBy = why;
  game.exact = false;
  game.phase = 'sweep';
  game.turn = null;
  log(game, { type: 'close', playerId: game.trick.at(-1).playerId, why });
}

/** The trick was swept: its winner leads, or the next player with cards if they finished. */
function afterSweep(game) {
  const seat = leaderFrom(game.players.map((p) => p.hand.length > 0), seatOf(game, game.trick.at(-1).playerId));
  startTrick(game, game.players[seat].id);
}

/** Passes the turn on to a seat, or closes the trick when nobody may answer (-1). */
function turnTo(game, seat, exact = false) {
  game.exact = exact;
  if (seat < 0) closeTrick(game);
  else game.turn = game.players[seat].id;
}

function endRound(game) {
  const n = game.players.length;
  const rest = game.players.filter((p) => p.hand.length).map((p) => p.id);
  const order = finalOrder(game.finished, rest, game.faults);
  const roles = {};
  const points = {};
  order.forEach((id, i) => {
    const p = playerOf(game, id);
    roles[id] = roleOf(i, n);
    points[id] = pointsFor(i, n);
    p.role = roles[id];
    p.total += points[id];
    if (i === 0) p.presidencies += 1;
  });
  for (const p of game.players) p.ready = p.isBot;
  game.order = order;
  game.roundResult = {
    round: game.round,
    order,
    roles,
    points,
    faults: [...game.faults],
    hands: Object.fromEntries(rest.map((id) => [id, [...playerOf(game, id).hand]])),
  };
  game.history.push(game.roundResult);
  game.phase = 'reveal';
  game.turn = null;
  log(game, { type: 'roundEnd', playerId: order[0] });
}

function afterReveal(game, rng) {
  if (game.round >= game.rounds) finish(game);
  else startRound(game, rng);
}

/** Highest total wins; ties go to the most presidencies, then to the best last round. */
function finish(game) {
  game.status = 'finished';
  game.phase = 'over';
  game.turn = null;
  const last = (p) => game.order.indexOf(p.id);
  const ranking = [...game.players]
    .sort((a, b) => b.total - a.total || b.presidencies - a.presidencies || last(a) - last(b))
    .map((p, i) => ({ playerId: p.id, rank: i + 1, total: p.total, presidencies: p.presidencies }));
  game.winnerId = ranking[0].playerId;
  game.results = { winnerId: game.winnerId, rounds: game.round, ranking };
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

/**
 * Actions, `{ type, ... }`:
 *   give { cards }   exchange: the Président (2 cards) or Vice-président (1) gives back
 *   play { cards }   my turn: cards of one rank
 *   pass             my turn, not when leading: out until the next trick; when only the same
 *                    rank may be laid (`exact`), loses this turn only
 *   ready            reveal: go on to the next round
 */
export function act(game, playerId, action, { rng = Math.random } = {}) {
  if (game.status !== 'playing') throw new GameError('GAME_OVER');
  const p = playerOf(game, playerId);
  if (!p) throw new GameError('NOT_IN_GAME');
  switch (action?.type) {
    case 'ready':
      if (game.phase !== 'reveal') throw new GameError('WRONG_PHASE');
      p.ready = true;
      if (game.players.every((x) => x.ready)) afterReveal(game, rng);
      break;
    case 'give':
      give(game, p, action.cards);
      break;
    case 'play':
      checkTurn(game, p);
      play(game, p, action.cards);
      break;
    case 'pass':
      checkTurn(game, p);
      if (!game.trick.length) throw new GameError('MUST_LEAD');
      if (game.exact) {
        log(game, { type: 'skip', playerId: p.id, declined: true });
      } else {
        p.passed = true;
        log(game, { type: 'pass', playerId: p.id });
      }
      turnTo(game, nextSeat(liveSeats(game), seatOf(game, p.id), seatOf(game, game.trick.at(-1).playerId)));
      break;
    default:
      throw new GameError('INVALID_ACTION');
  }
  game.seq += 1;
  return null;
}

function checkTurn(game, p) {
  if (game.phase !== 'play') throw new GameError('WRONG_PHASE');
  if (game.turn !== p.id) throw new GameError('NOT_YOUR_TURN');
}

function checkCards(p, cards) {
  if (!Array.isArray(cards) || !cards.length || new Set(cards).size !== cards.length) throw new GameError('INVALID_CARDS');
  if (!cards.every((c) => p.hand.includes(c))) throw new GameError('NOT_IN_HAND');
}

const without = (hand, cards) => hand.filter((c) => !cards.includes(c));

function give(game, p, cards) {
  if (game.phase !== 'exchange') throw new GameError('WRONG_PHASE');
  const x = game.exchange.find((e) => e.from === p.id);
  if (!x || x.given) throw new GameError('NOTHING_TO_GIVE');
  checkCards(p, cards);
  if (cards.length !== x.count) throw new GameError('GIVE_COUNT', { count: x.count });
  const to = playerOf(game, x.to);
  x.given = [...cards];
  p.hand = without(p.hand, cards);
  to.hand = sortHand([...to.hand, ...cards]);
  log(game, { type: 'gift', playerId: p.id, target: to.id, count: x.count, secret: [...cards] });
  // The Trou opens every round but the first.
  if (game.exchange.every((e) => e.given)) startTrick(game, game.order.at(-1));
}

function play(game, p, cards) {
  checkCards(p, cards);
  const rank = rankOf(cards[0]);
  if (cards.some((c) => rankOf(c) !== rank)) throw new GameError('SAME_RANK');
  const beat = toBeat(game);
  if (beat && cards.length !== beat.size) throw new GameError('WRONG_COUNT', { count: beat.size });
  if (beat && rank < beat.rank) throw new GameError('TOO_LOW');
  if (beat?.exact && rank !== beat.rank) throw new GameError('MUST_MATCH', { rank: beat.rank });

  p.hand = without(p.hand, cards);
  game.trick.push({ playerId: p.id, cards: [...cards], rank });
  game.played.push(...cards);
  log(game, { type: 'play', playerId: p.id, cards: [...cards] });

  if (!p.hand.length) {
    const fault = game.noTwoFinish && rank === TWO;
    (fault ? game.faults : game.finished).push(p.id);
    log(game, { type: 'out', playerId: p.id, fault, place: fault ? null : game.finished.length });
    if (game.players.filter((x) => x.hand.length).length <= 1) {
      endRound(game);
      return;
    }
  }
  const why = closing(rank, cards.length, beat, game);
  if (why) {
    closeTrick(game, why);
    return;
  }
  const same = game.skipEqual && beat?.rank === rank;
  const holds = (s) => game.players[s].hand.filter((c) => rankOf(c) === rank).length >= cards.length;
  const next = afterLay(liveSeats(game), seatOf(game, p.id), same, holds);
  if (next.skipped >= 0) log(game, { type: 'skip', playerId: game.players[next.skipped].id, by: p.id });
  turnTo(game, next.seat, next.exact);
}

/** After a pause: the deal, a trick left on the table, or the scores of a round. */
export function advance(game, { rng = Math.random } = {}) {
  if (game.status !== 'playing') return;
  if (game.phase === 'deal') afterDeal(game);
  else if (game.phase === 'sweep') afterSweep(game);
  else if (game.phase === 'reveal') afterReveal(game, rng);
  else return;
  game.seq += 1;
}

/** Who the game waits for, or null during a pause: the next giver, or the player to move. */
export function actorOf(game) {
  if (game.phase === 'exchange') return game.exchange.find((x) => !x.given).from;
  return game.phase === 'play' ? game.turn : null;
}

/** A small deterministic rng, for automatic moves (they get no rng from the platform). */
const seeded = (seed) => () => { seed = (seed * 16807 + 11) % 2147483647; return seed / 2147483647; };

/** Played for a player whose time ran out, or who is away: a "normal" robot plays for them. */
export function timeoutAction(game, playerId) {
  if (game.phase === 'reveal') return { type: 'ready' };
  return decide(viewFor(game, playerId), 'normal', seeded(game.seq + 1));
}

// ---------------------------------------------------------------------------
// View: everyone sees the table, the counts and the moves. Hands are private, and the cards
// exchanged are known only to the two players concerned.
// ---------------------------------------------------------------------------

export function viewFor(game, viewerId) {
  const me = playerOf(game, viewerId);
  const myTurn = game.phase === 'play' && game.turn === viewerId;
  return {
    status: game.status,
    phase: game.phase,
    me: viewerId,
    mySeat: seatOf(game, viewerId),
    round: game.round,
    rounds: game.rounds,
    botLevel: game.botLevel,
    skipEqual: game.skipEqual,
    twoCloses: game.twoCloses,
    fourCloses: game.fourCloses,
    noTwoFinish: game.noTwoFinish,
    turn: game.turn,
    hand: me ? [...me.hand] : [],
    trick: game.trick.map((t) => ({ ...t, cards: [...t.cards] })),
    trickNumber: game.trickNumber,
    closedBy: game.closedBy,
    toBeat: toBeat(game), // `exact`: only the same rank, or pass to lose this turn only
    canPass: myTurn && game.trick.length > 0,
    canPlay: myTurn && canAnswer(me.hand, toBeat(game)),
    played: [...game.played],
    exchange: game.exchange.map(({ from, to, count, received, given }) => ({
      from,
      to,
      count,
      done: !!given,
      ...(viewerId === from || viewerId === to ? { received: [...received], given: given && [...given] } : {}),
    })),
    finished: [...game.finished],
    faults: [...game.faults],
    players: game.players.map((p, seat) => ({
      id: p.id,
      isBot: p.isBot,
      seat,
      count: p.hand.length,
      passed: p.passed,
      role: p.role, // the title earned in the last finished round
      total: p.total,
      presidencies: p.presidencies,
      ready: p.ready,
    })),
    log: game.log.map(({ secret, ...e }) => (
      secret && (viewerId === e.playerId || viewerId === e.target) ? { ...e, cards: [...secret] } : e
    )),
    roundResult: game.roundResult,
    history: game.history,
    seq: game.seq,
    winnerId: game.winnerId,
    results: game.results,
  };
}
