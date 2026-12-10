import { useEffect, useRef, useState } from 'react';
import { GameError } from '../engine/index.js';
import { createRepudioPlugin } from '../server/index.js';
import Game from './Game.jsx';
import './fonts.js';
import './i18n.js';

const ME = 'me';
const BOTS = ['margaux', 'lucas', 'tito', 'ada', 'bruno'];
const NAMES = { me: 'Vous', margaux: 'Margaux', lucas: 'Lucas', tito: 'Tito', ada: 'Ada', bruno: 'Bruno' };
const TURN_MS = 30_000;
const plugin = createRepudioPlugin();
const hash = () => (typeof location !== 'undefined' ? location.hash : '');
// /#/dev/repudio?auto: I am played by a robot too (screenshots, long runs).
const AUTO = hash().includes('auto');

/**
 * Design review page for RepudIO (/#/dev/repudio): a whole game against robots on this
 * device, driven like the platform drives it (roll pause, robot think time, my clock).
 */
export default function Showcase() {
  const [opts, setOpts] = useState({ botLevel: 'normal', bots: 3, calza: true, palifico: true });
  const [game, setGame] = useState(() => make(opts));
  const [, setVersion] = useState(0);
  const [turn, setTurn] = useState(null);
  const [paused, setPaused] = useState(false);
  const [round, setRound] = useState(0);
  const timer = useRef(null);
  const bump = () => setVersion((x) => x + 1);

  function make(o) {
    const bots = BOTS.slice(0, o.bots);
    return plugin.createGame({ playerIds: [ME, ...bots], botIds: bots, settings: { ...plugin.defaultSettings, ...o }, rng: Math.random });
  }
  const restart = (patch = {}) => {
    const next = { ...opts, ...patch };
    setOpts(next);
    setGame(make(next));
    setRound((r) => r + 1);
    setTurn(null);
    setPaused(false);
  };

  const pending = plugin.pending(game);
  const key = pending?.key ?? 'none';
  useEffect(() => {
    clearTimeout(timer.current);
    if (!pending || paused) return undefined;
    const rng = Math.random;
    const now = Date.now();
    if (pending.autoMs != null) {
      // In AUTO, nobody waits for me at the reveal.
      const ms = AUTO && pending.waitFor ? 2500 : pending.autoMs;
      setTurn({ key, durationMs: ms, endsAt: now + ms, startedAt: now });
      timer.current = setTimeout(() => { plugin.advance(game, { rng }); bump(); }, ms);
      return () => clearTimeout(timer.current);
    }
    const isBot = pending.playerId !== ME || AUTO;
    const ms = isBot ? pending.botMs ?? 1200 : TURN_MS;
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

  // Development only: review scripts set up positions through this handle.
  useEffect(() => {
    if (import.meta.env?.DEV) window.__repudio = { game, refresh: bump, setPaused };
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
    onFinished: () => restart(),
  };
  const finished = plugin.isFinished(game);
  const room = {
    id: 'DEV',
    hostId: ME,
    status: finished ? 'finished' : 'playing',
    players: game.players.map((p) => ({ id: p.id, nickname: NAMES[p.id], connected: true })),
    turn: turn && { ...turn, pausedByHost: paused },
    game: plugin.view(game, ME, { turn, nickname: (id) => NAMES[id] }),
  };

  return (
    <>
      <Game key={round} room={room} local={local} />
      <details className="rp-devbar"><summary>revue</summary>
        <label>Robots <select value={opts.bots} onChange={(e) => restart({ bots: Number(e.target.value) })}>{[1, 2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}</select></label>
        <label>Niveau <select value={opts.botLevel} onChange={(e) => restart({ botLevel: e.target.value })}>{['easy', 'normal', 'hard'].map((l) => <option key={l}>{l}</option>)}</select></label>
        <label><input type="checkbox" checked={opts.calza} onChange={(e) => restart({ calza: e.target.checked })} /> pile juste</label>
        <label><input type="checkbox" checked={opts.palifico} onChange={(e) => restart({ palifico: e.target.checked })} /> palifico</label>
        <button type="button" onClick={() => restart()}>Nouvelle partie</button>
      </details>
      <style>{`
        .rp-devbar { position: fixed; left: 8px; top: calc(var(--safe-top, 0px) + 52px); z-index: 200; display: flex; flex-wrap: wrap; gap: 8px; align-items: center; padding: 4px 8px; border-radius: 6px; background: rgba(0,0,0,.6); color: #fff; font-size: 11px; opacity: .45; max-width: calc(100vw - 16px); }
        .rp-devbar:hover, .rp-devbar[open] { opacity: 1; }
        .rp-devbar summary { cursor: pointer; }
        .rp-devbar select, .rp-devbar button { font: inherit; }
      `}</style>
    </>
  );
}
