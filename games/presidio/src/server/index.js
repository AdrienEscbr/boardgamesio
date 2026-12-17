// PresidIO as a platform game plugin (see packages/core-server/src/plugin.js).
import {
  BOT_LEVELS, GameError, MAX_PLAYERS, MIN_PLAYERS, ROUNDS, act, actorOf, advance, createGame, decide, timeoutAction, viewFor,
} from '../engine/index.js';

export const TURN_SECONDS_OPTIONS = [15, 20, 30, 0]; // 0 = no time limit
// The next round starts when everyone is ready; this only unblocks a table if someone left.
const REVEAL_MS = 60_000;
// The cards are dealt before the first decision of a round.
const DEAL_MS = 1_800;
// A finished trick stays on the table for a moment.
const SWEEP_MS = 1_300;
// Four of a rank gathered: the table sees them come together first.
const FOUR_SCALE = 1.8;

function sanitizeSettings(base, patch = {}, { memberCount = 1 } = {}) {
  const next = { ...base };
  if (!patch || typeof patch !== 'object') return next;
  const pick = (field, allowed) => {
    if (patch[field] === undefined) return;
    if (!allowed.includes(patch[field])) throw new GameError('INVALID_SETTINGS', { field });
    next[field] = patch[field];
  };
  pick('rounds', ROUNDS);
  pick('botLevel', BOT_LEVELS);
  pick('skipEqual', [true, false]);
  pick('twoCloses', [true, false]);
  pick('fourCloses', [true, false]);
  pick('noTwoFinish', [true, false]);
  pick('turnSeconds', TURN_SECONDS_OPTIONS);
  if (patch.maxPlayers !== undefined) {
    const n = patch.maxPlayers;
    if (!Number.isInteger(n) || n < MIN_PLAYERS || n > MAX_PLAYERS || n < memberCount) throw new GameError('INVALID_SETTINGS', { field: 'maxPlayers' });
    next.maxPlayers = n;
  }
  return next;
}

/** Pauses are configurable so tests can run at full speed. */
export function createPresidioPlugin({ revealMs = REVEAL_MS, dealMs = DEAL_MS, sweepMs = SWEEP_MS } = {}) {
  return {
    id: 'presidio',
    name: 'PresidIO',
    minPlayers: MIN_PLAYERS,
    maxPlayers: MAX_PLAYERS,
    defaultSettings: {
      rounds: 5, botLevel: 'normal', skipEqual: true, twoCloses: true, fourCloses: true, noTwoFinish: true, turnSeconds: 20, maxPlayers: 4,
    },
    sanitizeSettings,

    createGame: ({ playerIds, botIds, settings, rng }) => createGame({ playerIds, botIds, settings, rng }),
    act: (game, playerId, action, { rng }) => act(game, playerId, action, { rng }),

    pending(game) {
      if (game.status !== 'playing') return null;
      const { round, phase } = game;
      if (phase === 'deal') return { key: `r${round}-deal`, autoMs: dealMs };
      if (phase === 'sweep') return { key: `r${round}-t${game.trickNumber}-sweep`, autoMs: sweepMs * (game.closedBy === 'four' ? FOUR_SCALE : 1) };
      if (phase === 'reveal') {
        return { key: `r${round}-reveal`, autoMs: revealMs, waitFor: game.players.filter((p) => !p.ready).map((p) => p.id) };
      }
      const playerId = actorOf(game);
      // The other giver may answer first: that must not restart this one's clock.
      if (phase === 'exchange') return { key: `r${round}-give-${playerId}`, playerId };
      return { key: `s${game.seq}`, playerId };
    },

    advance: (game, { rng }) => advance(game, { rng }),
    // Time out or away: a "normal" robot plays for the player.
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

export const presidio = createPresidioPlugin();
export default presidio;
