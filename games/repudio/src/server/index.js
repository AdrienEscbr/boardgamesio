// RepudIO as a platform game plugin (see packages/core-server/src/plugin.js).
import {
  BOT_LEVELS, GameError, MAX_PLAYERS, MIN_PLAYERS, act, advance, createGame, decide, timeoutAction, viewFor,
} from '../engine/index.js';

export const TURN_SECONDS_OPTIONS = [15, 30, 60, 0]; // 0 = no time limit
// The cups stay lifted until everyone is ready; this only unblocks a table if someone left.
const REVEAL_MS = 60_000;
// The cups shake before the first bid of a round.
const ROLL_MS = 1_400;
// A robot takes its time, so the table can follow the bids.
const BOT_MS = 1_600;

function sanitizeSettings(base, patch = {}, { memberCount = 1 } = {}) {
  const next = { ...base };
  if (!patch || typeof patch !== 'object') return next;
  const pick = (field, allowed) => {
    if (patch[field] === undefined) return;
    if (!allowed.includes(patch[field])) throw new GameError('INVALID_SETTINGS', { field });
    next[field] = patch[field];
  };
  pick('botLevel', BOT_LEVELS);
  pick('calza', [true, false]);
  pick('palifico', [true, false]);
  pick('turnSeconds', TURN_SECONDS_OPTIONS);
  if (patch.maxPlayers !== undefined) {
    const n = patch.maxPlayers;
    if (!Number.isInteger(n) || n < MIN_PLAYERS || n > MAX_PLAYERS || n < memberCount) throw new GameError('INVALID_SETTINGS', { field: 'maxPlayers' });
    next.maxPlayers = n;
  }
  return next;
}

/** Pauses are configurable so tests can run at full speed. */
export function createRepudioPlugin({ revealMs = REVEAL_MS, rollMs = ROLL_MS, botMs = BOT_MS } = {}) {
  return {
    id: 'repudio',
    name: 'RepudIO',
    minPlayers: MIN_PLAYERS,
    maxPlayers: MAX_PLAYERS,
    defaultSettings: { botLevel: 'normal', calza: true, palifico: true, turnSeconds: 30, maxPlayers: 4 },
    sanitizeSettings,

    createGame: ({ playerIds, botIds, settings, rng }) => createGame({ playerIds, botIds, settings, rng }),

    act(game, playerId, action, { rng }) {
      if (game.rolling) throw new GameError('ROLLING');
      return act(game, playerId, action, { rng });
    },

    pending(game) {
      if (game.status !== 'playing') return null;
      if (game.phase === 'reveal') {
        const waitFor = game.players.filter((p) => !p.ready).map((p) => p.id);
        return { key: `r${game.round}-reveal`, autoMs: revealMs, waitFor };
      }
      if (game.rolling) return { key: `r${game.round}-roll`, autoMs: rollMs };
      return { key: `s${game.seq}`, playerId: game.turn, botMs };
    },

    advance(game, { rng }) {
      if (game.rolling) {
        game.rolling = false;
        game.seq += 1;
        return;
      }
      advance(game, { rng });
    },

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

export const repudio = createRepudioPlugin();
export default repudio;
