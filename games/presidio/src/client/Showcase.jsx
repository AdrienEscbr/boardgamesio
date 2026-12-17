import { useEffect, useRef, useState } from 'react';
import { GameError } from '../engine/index.js';
import { createPresidioPlugin } from '../server/index.js';
import Game from './Game.jsx';
import './i18n.js';

const ME = 'me';
const BOTS = ['margaux', 'lucas', 'tito', 'ada', 'bruno', 'ines', 'solal'];
const NAMES = { me: 'Vous', margaux: 'Margaux', lucas: 'Lucas', tito: 'Tito', ada: 'Ada', bruno: 'Bruno', ines: 'Inès', solal: 'Solal' };
const TURN_MS = 30_000;
const plugin = createPresidioPlugin();
const hash = () => (typeof location !== 'undefined' ? location.hash : '');
// /#/dev/presidio?auto: I am played by a robot too (screenshots, long runs).
const AUTO = hash().includes('auto');

/**
 * Design review page for PresidIO (/#/dev/presidio): a whole game against robots on this
 * device, driven like the platform drives it (pauses, robot think time, my clock).
 */
export default function Showcase() {
  const [opts, setOpts] = useState({ botLevel: 'normal', bots: 3, rounds: 3, skipEqual: true, twoCloses: true, fourCloses: true, noTwoFinish: true });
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
      const ms = AUTO && pending.waitFor ? 9000 : pending.autoMs;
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
    if (import.meta.env?.DEV) window.__presidio = { game, plugin, refresh: bump, setPaused, restart };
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
      <details className="pi-devbar"><summary>revue</summary>
        <label>Robots <select value={opts.bots} onChange={(e) => restart({ bots: Number(e.target.value) })}>{[2, 3, 4, 5, 6, 7].map((n) => <option key={n}>{n}</option>)}</select></label>
        <label>Niveau <select value={opts.botLevel} onChange={(e) => restart({ botLevel: e.target.value })}>{['easy', 'normal', 'hard'].map((l) => <option key={l}>{l}</option>)}</select></label>
        {[['skipEqual', 'même valeur'], ['twoCloses', 'le 2 ferme'], ['fourCloses', 'carré fermé'], ['noTwoFinish', 'pas de fin sur un 2']].map(([k, label]) => (
          <label key={k}><input type="checkbox" checked={opts[k]} onChange={(e) => restart({ [k]: e.target.checked })} /> {label}</label>
        ))}
        <button type="button" onClick={() => restart()}>Nouvelle partie</button>
      </details>
      <style>{`
        .pi-devbar { position: fixed; left: 8px; top: calc(var(--safe-top, 0px) + 52px); z-index: 200; display: flex; flex-wrap: wrap; gap: 8px; align-items: center; padding: 4px 8px; border-radius: 6px; background: rgba(0,0,0,.6); color: #fff; font-size: 11px; opacity: .45; max-width: calc(100vw - 16px); }
        .pi-devbar:hover, .pi-devbar[open] { opacity: 1; }
        .pi-devbar summary { cursor: pointer; }
        .pi-devbar select, .pi-devbar button { font: inherit; }
      `}</style>
    </>
  );
}
