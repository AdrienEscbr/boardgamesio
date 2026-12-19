// MetropolIO as a platform game plugin (see packages/core-server/src/plugin.js).
import {
  BOT_LEVELS, DEALT, GameError, LIMITS, MAX_PLAYERS, MIN_PLAYERS, START_CASH, act, actorOf, advance, createGame, decide, timeoutAction, viewFor,
} from '../engine/index.js';

export const TURN_SECONDS_OPTIONS = [20, 30, 60, 0]; // 0 = no time limit
// The pawn walks from space to space before the space is settled.
const STEP_MS = 170;
const MOVE_MS = 500;
// A card stays in front of the table long enough to be read.
const CARD_MS = 2600;
const DICE_MS = 1400; // the dice tumble before the pawn walks (client: Board.jsx, DICE_S)
// A trade is not hurried, to answer or to put together: the clock of the turn stops (a long
// limit remains, so an absent player does not hold the table: the platform shortens it for the away).
const TRADE_MS = 5 * 60_000;
// Robots take a little longer over what the table wants to follow.
const BOT_THINK_MS = { buy: 1300, auction: 900, trade: 1600 };

function sanitizeSettings(base, patch = {}, { memberCount = 1 } = {}) {
  const next = { ...base };
  if (!patch || typeof patch !== 'object') return next;
  const pick = (field, allowed) => {
    if (patch[field] === undefined) return;
    if (!allowed.includes(patch[field])) throw new GameError('INVALID_SETTINGS', { field });
    next[field] = patch[field];
  };
  pick('startCash', START_CASH);
  pick('limit', LIMITS);
  pick('dealt', DEALT);
  pick('pot', [true, false]);
  pick('botLevel', BOT_LEVELS);
  pick('turnSeconds', TURN_SECONDS_OPTIONS);
  if (patch.maxPlayers !== undefined) {
    const n = patch.maxPlayers;
    if (!Number.isInteger(n) || n < MIN_PLAYERS || n > MAX_PLAYERS || n < memberCount) throw new GameError('INVALID_SETTINGS', { field: 'maxPlayers' });
    next.maxPlayers = n;
  }
  return next;
}

/** Pauses are configurable so tests can run at full speed. */
export function createMetropolioPlugin({ stepMs = STEP_MS, moveMs = MOVE_MS, cardMs = CARD_MS, diceMs = DICE_MS, tradeMs = TRADE_MS } = {}) {
  return {
    id: 'metropolio',
    name: 'MetropolIO',
    minPlayers: MIN_PLAYERS,
    maxPlayers: MAX_PLAYERS,
    defaultSettings: {
      startCash: 1500, limit: 'none', dealt: 0, pot: false, botLevel: 'normal', turnSeconds: 30, maxPlayers: 4,
    },
    sanitizeSettings,

    createGame: ({ playerIds, botIds, settings, rng, now }) => createGame({ playerIds, botIds, settings, rng, now }),
    act: (game, playerId, action, { rng, now }) => act(game, playerId, action, { rng, now }),

    pending(game) {
      if (game.status !== 'playing') return null;
      const key = `s${game.seq}`;
      if (game.phase === 'moving') return { key, autoMs: (game.move.dice ? diceMs : 0) + moveMs + stepMs * game.move.steps };
      if (game.phase === 'card') return { key, autoMs: cardMs };
      const playerId = actorOf(game);
      const botMs = BOT_THINK_MS[game.phase];
      const out = botMs ? { key, playerId, botMs } : { key, playerId };
      if (game.phase === 'trade' || game.drafting === playerId) out.durationMs = tradeMs;
      return out;
    },

    advance: (game, { now }) => advance(game, { now }),
    // Time out or away: the shortest way on (see `timeoutAction`).
    timeoutAction,
    isFinished: (game) => game.status === 'finished',

    view(game, viewerId, { turn, nickname }) {
      const v = viewFor(game, viewerId);
      v.players = v.players.map((p) => ({ ...p, nickname: nickname(p.id) }));
      v.turnClock = turn;
      return v;
    },

    bot: (view, playerId, rng) => decide(view, view.botLevel, rng),
  };
}

export const metropolio = createMetropolioPlugin();
export default metropolio;
