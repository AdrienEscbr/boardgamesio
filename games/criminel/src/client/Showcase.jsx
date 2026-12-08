import { useEffect, useRef, useState } from 'react';
import { GameError } from '../engine/index.js';
import { createCriminelPlugin } from '../server/index.js';
import Game from './Game.jsx';
import Results from './Results.jsx';
import './i18n.js';

const ME = 'me';
const BOTS = ['ada', 'turing', 'hopper', 'lovelace', 'knuth'];
const NAMES = { me: 'Vous', ada: 'Ada', turing: 'Turing', hopper: 'Hopper', lovelace: 'Lovelace', knuth: 'Knuth' };
const TURN_MS = 45_000;
const hash = () => (typeof location !== 'undefined' ? location.hash : '');
// /#/dev/criminel?auto: I am played by a robot too (screenshots, long runs). &n=3..6 players.
const AUTO = hash().includes('auto');
// &fast: everything five times faster (to reach the end of a game quickly).
const FAST = hash().includes('fast');
const plugin = createCriminelPlugin({ pace: FAST ? 0.2 : 1 });
const START = Number(hash().match(/n=(\d)/)?.[1]) || 4;
let games = 0;

/**
 * Design review page for CriminelIO (/#/dev/criminel): a whole game against robots on this
 * device, driven like the platform drives it (robots, clocks).
 */
export default function Showcase() {
  const [opts, setOpts] = useState({ n: START, botLevel: 'normal' });
  const [game, setGame] = useState(() => make(opts));
  const [, setVersion] = useState(0);
  const [turn, setTurn] = useState(null);
  const [paused, setPaused] = useState(false);
  const [results, setResults] = useState(false); // the platform's results screen, after the end
  const timer = useRef(null);
  const bump = () => setVersion((x) => x + 1);

  function make(o) {
    games += 1;
    const bots = BOTS.slice(0, o.n - 1);
    const g = plugin.createGame({ playerIds: [ME, ...bots], botIds: bots, settings: { ...plugin.defaultSettings, ...o }, rng: Math.random });
    g.devId = games;
    if (AUTO) g.autoNext[ME] = true; // nobody to press « Continuer »
    return g;
  }
  const restart = (patch = {}) => {
    const next = { ...opts, ...patch };
    setOpts(next);
    setGame(make(next));
    setTurn(null);
    setPaused(false);
    setResults(false);
  };

  // The platform's loop: robots after a short think, my clock.
  const pending = plugin.pending(game);
  const key = pending?.key ?? 'none';
  useEffect(() => {
    clearTimeout(timer.current);
    if (!pending || paused) return undefined;
    const rng = Math.random;
    // A beat: the table watches what just happened, then the platform moves on.
    if (pending.autoMs != null) {
      setTurn(null);
      timer.current = setTimeout(() => { plugin.advance(game, { rng }); bump(); }, pending.autoMs);
      return () => clearTimeout(timer.current);
    }
    const isBot = pending.playerId !== ME || AUTO;
    const ms = isBot ? pending.botMs ?? 1200 : TURN_MS;
    const now = Date.now();
    setTurn({ key, playerId: pending.playerId, durationMs: ms, endsAt: now + ms, startedAt: now });
    timer.current = setTimeout(() => {
      if (isBot) {
        const view = plugin.view(game, pending.playerId, { turn: null, nickname: (id) => NAMES[id] });
        try { plugin.act(game, pending.playerId, plugin.bot(view, pending.playerId, rng), { rng }); } catch { plugin.act(game, pending.playerId, plugin.timeoutAction(game, pending.playerId), { rng }); }
      } else plugin.act(game, ME, plugin.timeoutAction(game, ME), { rng });
      bump();
    }, ms);
    return () => clearTimeout(timer.current);
  }, [game, key, paused]); // eslint-disable-line react-hooks/exhaustive-deps

  // Development only: the review scripts set up positions through this handle.
  useEffect(() => {
    if (import.meta.env?.DEV) window.__criminel = { game, refresh: bump, setPaused };
  });

  const local = {
    me: ME,
    async act(action) {
      try {
        plugin.act(game, ME, action, { rng: Math.random });
      } catch (e) {
        throw e instanceof GameError ? { code: e.code, details: e.details } : e;
      }
      bump();
    },
    togglePause: () => setPaused((p) => !p),
    onFinished: () => setResults(true),
  };
  const finished = plugin.isFinished(game);
  const room = {
    id: `DEV${game.devId}`,
    hostId: ME,
    status: finished ? 'finished' : 'playing',
    players: game.players.map((p) => ({ id: p.id, nickname: NAMES[p.id], connected: true })),
    turn: turn && { ...turn, pausedByHost: paused },
    game: plugin.view(game, ME, { turn, nickname: (id) => NAMES[id] }),
  };

  return (
    <>
      {results && finished
        ? <Results room={room} me={ME} onViewBoard={() => setResults(false)} />
        : <Game key={game.devId} room={room} local={local} />}
      <details className="cr-devbar"><summary>revue</summary>
        <label>Joueurs <select value={opts.n} onChange={(e) => restart({ n: Number(e.target.value) })}>{[3, 4, 5, 6].map((n) => <option key={n}>{n}</option>)}</select></label>
        <label>Robots <select value={opts.botLevel} onChange={(e) => restart({ botLevel: e.target.value })}>{['easy', 'normal', 'hard'].map((l) => <option key={l}>{l}</option>)}</select></label>
        <button type="button" onClick={() => restart()}>Nouvelle partie</button>
      </details>
      <style>{`
        .cr-devbar { position: fixed; left: 8px; bottom: calc(var(--safe-bottom, 0px) + 8px); z-index: 200; display: flex; flex-wrap: wrap; gap: 8px; align-items: center; max-width: calc(100vw - 16px); padding: 4px 8px; border-radius: 10px; background: rgba(0,0,0,.6); color: #fff; font-size: 11px; opacity: .4; }
        .cr-devbar:hover, .cr-devbar[open] { opacity: 1; }
        .cr-devbar summary { cursor: pointer; }
        .cr-devbar select, .cr-devbar button { font: inherit; }
      `}</style>
    </>
  );
}
