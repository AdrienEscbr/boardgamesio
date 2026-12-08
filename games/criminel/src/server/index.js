// CriminelIO as a platform game plugin (see packages/core-server/src/plugin.js).
import {
  BOT_LEVELS, GameError, MAX_PLAYERS, MIN_PLAYERS, act, createGame, decide, endWait, timeoutAction, viewFor, waitingFor,
} from '../engine/index.js';

export const TURN_SECONDS_OPTIONS = [20, 30, 45, 60];
/**
 * Between two turns the table waits for « Continuer » with no clock. This is only a safety net
 * for a player who stays connected but has left the table (players who are away are not waited
 * for at all).
 */
export const WAIT_NOTES_MS = 15 * 60_000;

function sanitizeSettings(base, patch = {}, { memberCount = 1 } = {}) {
  const next = { ...base };
  if (!patch || typeof patch !== 'object') return next;
  const pick = (field, allowed) => {
    if (patch[field] === undefined) return;
    if (!allowed.includes(patch[field])) throw new GameError('INVALID_SETTINGS', { field });
    next[field] = patch[field];
  };
  pick('botLevel', BOT_LEVELS);
  pick('turnSeconds', TURN_SECONDS_OPTIONS);
  if (patch.maxPlayers !== undefined) {
    const n = patch.maxPlayers;
    if (!Number.isInteger(n) || n < MIN_PLAYERS || n > MAX_PLAYERS || n < memberCount) throw new GameError('INVALID_SETTINGS', { field: 'maxPlayers' });
    next.maxPlayers = n;
  }
  return next;
}

/**
 * The pace of the table, in ms. Robots think before each step (`botMs`) so their moves can be
 * followed; after a hypothesis is answered the table pauses while the answers are shown one by
 * one (the client plays them in the same rhythm, see Game.jsx `PACE`).
 */
export const PACE = {
  bot: { start: 1500, move: 1100, suggest: 1700, accuse: 1500, refute: 1700 },
  hypothesis: 1700, // the hypothesis itself, before the first answer
  pass: 900, // each player who has none of the cards
  answer: 2200, // the card shown, or nobody could refute
  accuse: 4300, // the file opening at the core
  solved: 6000, // the right accusation: the file opens, then the results
};

/** How long the table watches a beat. */
export const beatMs = (beat) => (beat.kind === 'answers' ? PACE.hypothesis + beat.passes * PACE.pass + PACE.answer : PACE[beat.kind]);

/** `pace`: 1 in play, 0 in tests (no pause at all). */
export function createCriminelPlugin({ pace = 1 } = {}) {
  return {
    id: 'criminel',
    name: 'CriminelIO',
    minPlayers: MIN_PLAYERS,
    maxPlayers: MAX_PLAYERS,
    defaultSettings: { botLevel: 'normal', turnSeconds: 30, maxPlayers: 4 },
    sanitizeSettings,

    createGame: ({ playerIds, botIds, settings, rng }) => createGame({ playerIds, botIds, settings, rng }),
    act(game, playerId, action, { rng }) {
      // Getting ready for the next turn is fine while the table watches.
      if (game.beat && !['continue', 'autoNext'].includes(action?.type)) throw new GameError('WAIT');
      return act(game, playerId, action, { rng });
    },

    pending(game) {
      // The last beat (the file opening) plays before the platform shows the results.
      if (game.status !== 'playing' && !game.beat) return null;
      if (game.beat) return { key: `b${game.seq}`, autoMs: Math.round(beatMs(game.beat) * pace) };
      // Notes between two turns: the platform goes on when everyone is ready (the game says so),
      // when no one it waits for is here, or (safety net only) after WAIT_NOTES_MS.
      if (game.waiting) return { key: `w${game.turnNumber}`, autoMs: Math.round(WAIT_NOTES_MS * pace), waitFor: waitingFor(game) };
      // `seq` changes with every action: each step is a new decision (and a new clock).
      const playerId = game.step === 'refute' ? game.query.responder : game.turn;
      return { key: `s${game.seq}`, playerId, botMs: Math.round((PACE.bot[game.step] ?? 1200) * pace) };
    },

    // The end of a beat: the next decision starts.
    advance(game) {
      if (game.beat) game.beat = null;
      else endWait(game);
      game.seq += 1;
    },

    // Time out or away: a "normal" robot plays for the player.
    timeoutAction,
    isFinished: (game) => game.status === 'finished' && !game.beat,

    view(game, viewerId, { turn, nickname }) {
      const v = viewFor(game, viewerId);
      v.players = v.players.map((p) => ({ ...p, nickname: nickname(p.id) }));
      v.turnClock = turn;
      return v;
    },

    bot: (view, playerId, rng) => decide(view, view.botLevel, rng),
  };
}

export const criminel = createCriminelPlugin();
export default criminel;
