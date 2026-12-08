// The station's plan, drawn in SVG from the engine's ASCII map: hull, corridor plates, modules
// in tinted glass with their doors, the core as a reactor, pawns and weapons. During my move the
// reachable cells and modules light up; hovering (or a first tap) previews the path.
import { useEffect, useMemo, useState } from 'react';
import { animate, motion, useMotionValue } from 'motion/react';
import { SUSPECTS, WEAPONS } from '../engine/cards.js';
import { AREA_OF, BOARD, CORE, HEIGHT, MAP, TUBES, WIDTH, colOf, isCell, rowOf } from '../engine/board.js';
import { Glyph, Insignia } from './art.jsx';
import { ROOM_INFO, SUSPECT_INFO, WEAPON_INFO } from './i18n.js';

const U = 10;
/** Pawn size (scale of a 24-unit insignia) and slot spacing inside a module. */
const PAWN = 0.42;
const SLOT = 10.5;
/** The corridor texture (floor.*) repeats every 2 cells. */
const FLOOR_TILE = 2 * U;

// Illustrations dropped into ./assets (see assets/README.md) replace the vector look:
// - plateau-vaisseau-complet.svg, the whole ship drawn on the map's layout (19 × 23 cells);
// - or one by one: <area id>.webp|png|jpg for a module or the core, floor.* for the corridors.
const ART_FILES = import.meta.glob('./assets/*.{svg,webp,png,jpg,jpeg,avif}', { eager: true, import: 'default', query: '?url' });
const ART = Object.fromEntries(Object.entries(ART_FILES).map(([path, url]) => [path.match(/([\w-]+)\.\w+$/)[1], url]));
const SHIP = ART['plateau-vaisseau-complet'];
const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---- geometry, computed once -------------------------------------------------------------
const RECT = {};
for (const [id, a] of Object.entries(BOARD.areas)) {
  const rows = a.cells.map(rowOf);
  const cols = a.cells.map(colOf);
  const r0 = Math.min(...rows);
  const c0 = Math.min(...cols);
  RECT[id] = { x: c0 * U, y: r0 * U, w: (Math.max(...cols) - c0 + 1) * U, h: (Math.max(...rows) - r0 + 1) * U };
}
/** Door bars: the edge between a door cell of a module and the corridor cell in front of it. */
const DOORS = [];
for (const [id, a] of Object.entries(BOARD.areas)) {
  for (const d of a.doors) {
    const r = rowOf(d);
    const c = colOf(d);
    for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const ch = MAP[r + dr]?.[c + dc];
      if (!ch || !/[a-z]/.test(ch) || AREA_OF[ch.toUpperCase()] !== id) continue;
      if (dr) { const y = Math.max(r, r + dr) * U; DOORS.push({ id, key: `${d}-${dr}`, x1: c * U + 2, y1: y, x2: c * U + 8, y2: y }); }
      else { const x = Math.max(c, c + dc) * U; DOORS.push({ id, key: `${d}-${dc}`, x1: x, y1: r * U + 2, x2: x, y2: r * U + 8 }); }
    }
  }
}
const CELLS = [...BOARD.corridor];
const centreOf = (cell) => ({ x: colOf(cell) * U + U / 2, y: rowOf(cell) * U + U / 2 });
/** A tube hatch sits on the module's outer side (the hull), halfway down. */
const TUBE_SIDE = { observatory: 0, engine: 0, lab: 1, dock: 1 };
export const tubeSpot = (id) => {
  const r = RECT[id];
  return { x: r.x + (TUBE_SIDE[id] ? r.w - 6.5 : 6.5), y: r.y + r.h / 2 };
};

/** A pawn's resting place: a corridor cell's centre, or its own slot inside an area. */
export function spotOf(pos, suspect) {
  if (isCell(pos)) return centreOf(pos);
  const r = RECT[pos];
  const i = SUSPECTS.indexOf(suspect);
  if (pos === CORE) {
    // No pawn straight above or below the centre: the label sits at the bottom.
    const a = (i / SUSPECTS.length) * Math.PI * 2 - Math.PI / 3;
    return { x: r.x + r.w / 2 + Math.cos(a) * 14, y: r.y + r.h / 2 + Math.sin(a) * 14 };
  }
  return { x: r.x + r.w / 2 + ((i % 3) - 1) * SLOT, y: r.y + r.h / 2 + (Math.floor(i / 3) - 0.5) * SLOT + 1.5 };
}
const weaponSpot = (room, weapon) => {
  const r = RECT[room];
  return { x: r.x + r.w / 2 + (WEAPONS.indexOf(weapon) - 2.5) * 7.6, y: r.y + r.h - 4.6 };
};

/** The latest move of each pawn in the log: how it got where it is (walk, tube, pulled). */
function lastMoves(log, players) {
  const bySuspect = Object.fromEntries(players.map((p) => [p.id, p.suspect]));
  const out = {};
  for (const e of log) {
    if (e.type === 'move') out[bySuspect[e.playerId]] = { id: e.id, mode: 'walk', path: e.path, to: e.to };
    else if (e.type === 'tube') out[bySuspect[e.playerId]] = { id: e.id, mode: 'warp' };
    else if (e.type === 'suggest') out[e.suspect] = { id: e.id, mode: 'pull' };
  }
  return out;
}

// ---- pieces -----------------------------------------------------------------------------

/** A module's name on a dark band across its top: readable over any illustration. */
function Label({ r, text, core = false }) {
  const w = Math.min(r.w - 6, text.length * 3.3 + 7);
  const y = core ? r.y + r.h - 8.5 : r.y + 2.2;
  return (
    <g className={`cr-label ${core ? 'is-core' : ''}`} pointerEvents="none">
      <rect x={r.x + (r.w - w) / 2} y={y} width={w} height="6.4" rx="3.2" />
      <text x={r.x + r.w / 2} y={y + 4.6} textAnchor="middle">{text}</text>
    </g>
  );
}

function Pawn({ suspect, at, move, me, active, eliminated, ghost }) {
  const mx = useMotionValue(at.x);
  const my = useMotionValue(at.y);
  const op = useMotionValue(1);
  useEffect(() => {
    const px = mx.get();
    const py = my.get();
    if (px === at.x && py === at.y) return undefined;
    if (reduced()) { mx.set(at.x); my.set(at.y); return undefined; }
    let xs;
    let ys;
    let opts;
    if (move?.mode === 'walk' && move.path?.length) {
      const pts = move.path.map(centreOf);
      if (isCell(move.to)) pts.pop();
      xs = [px, ...pts.map((p) => p.x), at.x];
      ys = [py, ...pts.map((p) => p.y), at.y];
      opts = { duration: 0.15 * (xs.length - 1), ease: 'linear' };
    } else if (move?.mode === 'warp') {
      const o = animate(op, [1, 0, 0, 1], { duration: 0.9, times: [0, 0.4, 0.6, 1] });
      const a = animate(mx, [px, px, at.x, at.x], { duration: 0.9, times: [0, 0.45, 0.55, 1] });
      const b = animate(my, [py, py, at.y, at.y], { duration: 0.9, times: [0, 0.45, 0.55, 1] });
      return () => { o.stop(); a.stop(); b.stop(); };
    } else {
      xs = [px, at.x];
      ys = [py, at.y];
      opts = { duration: 0.75, ease: [0.3, 0.1, 0.2, 1] };
    }
    const a = animate(mx, xs, opts);
    const b = animate(my, ys, opts);
    return () => { a.stop(); b.stop(); };
  }, [at.x, at.y]); // eslint-disable-line react-hooks/exhaustive-deps
  const color = SUSPECT_INFO[suspect].color;
  return (
    <motion.g className={`cr-pawn ${me ? 'is-me' : ''} ${active ? 'is-active' : ''} ${eliminated ? 'is-out' : ''} ${ghost ? 'is-neutral' : ''}`} style={{ x: mx, y: my, opacity: op }} data-suspect={suspect}>
      <circle r="5.6" className="cr-pawn__shadow" />
      {active && <circle className="cr-pawn__halo" r="7.4" fill="none" stroke={color} />}
      <g transform={`scale(${PAWN})`}><Insignia suspect={suspect} bare dim={ghost} /></g>
      {me && <circle r="6" fill="none" stroke="#fff" strokeWidth="0.65" strokeDasharray="1.6 1.1" />}
      {eliminated && <path d="M-3.2-3.2 3.2 3.2M3.2-3.2-3.2 3.2" stroke="#ff5f57" strokeWidth="1.3" strokeLinecap="round" />}
    </motion.g>
  );
}

/** A tube's way: a dashed arc to the opposite hatch, and the destination's name by the hatch. */
function TubeHint({ from }) {
  const to = TUBES[from];
  const a = tubeSpot(from);
  const b = tubeSpot(to);
  const mid = { x: (WIDTH * U) / 2, y: (HEIGHT * U) / 2 };
  // Bend the arc away from the centre, so it does not cross the core.
  const ctl = { x: mid.x + (a.y < mid.y ? 1 : -1) * 38, y: mid.y + (a.x < mid.x ? -1 : 1) * 30 };
  const text = `→ ${ROOM_INFO[to].short.toUpperCase()}`;
  const w = text.length * 3.3 + 7;
  const left = TUBE_SIDE[from] === 0;
  const tx = left ? a.x + 5 : a.x - 5 - w;
  return (
    <g className="cr-tubehint" pointerEvents="none">
      <path d={`M${a.x} ${a.y} Q${ctl.x} ${ctl.y} ${b.x} ${b.y}`} className="cr-tubehint__arc" />
      <circle cx={b.x} cy={b.y} r="5.2" className="cr-tubehint__end" />
      <g className="cr-label is-tube">
        <rect x={tx} y={a.y - 3.2} width={w} height="6.4" rx="3.2" />
        <text x={tx + w / 2} y={a.y + 1.4} textAnchor="middle">{text}</text>
      </g>
    </g>
  );
}

function Weapon({ weapon, room }) {
  const at = weaponSpot(room, weapon);
  return (
    <motion.g className="cr-weapon" initial={false} animate={{ x: at.x, y: at.y }} transition={{ type: 'spring', bounce: 0.25, duration: 0.8 }}>
      <title>{WEAPON_INFO[weapon].name}</title>
      <circle r="3.5" className="cr-weapon__disc" />
      <g transform="translate(-2.6 -2.6) scale(0.217)"><Glyph name={weapon} bare strokeWidth={2.2} /></g>
    </motion.g>
  );
}

/**
 * @param v        the view
 * @param players  view players (with nicknames)
 * @param me       my id
 * @param targets  null, or { cells: {cell: path}, areas: {id: path} } (my move)
 * @param selected the destination tapped once (touch), previewed
 * @param onTarget (to, pointerType) a reachable destination was chosen
 * @param tube     the module a tube would take me to (start step), or null
 * @param onTube   take the tube
 * @param focus    an area to spotlight (a hypothesis being made there)
 */
export default function Board({ v, players, me, targets, selected, onTarget, tube, onTube, focus, tubeHint }) {
  const [hover, setHover] = useState(null);
  // A tube pointed at (hover, a tap, or the dock's tube button): where it leads is shown.
  const [tubeHover, setTubeHover] = useState(null);
  const shownTube = tubeHover ?? tubeHint ?? null;
  const moves = useMemo(() => lastMoves(v.log, players), [v.log, players]);
  const meP = players.find((p) => p.id === me);
  const myPos = meP ? v.pawns[meP.suspect] : null;
  const activeId = v.step === 'refute' ? v.query?.responder : v.turn;
  const preview = targets ? (hover ?? selected) : null;
  const previewPath = useMemo(() => {
    if (preview == null || !targets || !meP) return null;
    const path = isCell(preview) ? targets.cells[preview] : targets.areas[preview];
    if (!path) return null;
    const pts = [spotOf(myPos, meP.suspect), ...path.map(centreOf)];
    if (!isCell(preview)) pts.push(spotOf(preview, meP.suspect));
    return pts;
  }, [preview, targets, myPos, meP]);
  const reachCells = targets ? new Set(Object.keys(targets.cells).map(Number)) : null;
  const reachAreas = targets ? new Set(Object.keys(targets.areas)) : null;
  const pick = (to, e) => onTarget?.(to, e.pointerType || 'mouse');
  useEffect(() => { if (!targets) setHover(null); }, [targets]);

  return (
    <svg className={`cr-board ${targets ? 'is-moving' : ''} ${SHIP ? 'has-ship' : ''}`} viewBox={`-5 -5 ${WIDTH * U + 10} ${HEIGHT * U + 10}`} preserveAspectRatio="xMidYMid meet" role="group" aria-label="Plan de la station">
      <defs>
        <radialGradient id="cr-core-glow">
          <stop offset="0" stopColor="#7cf3ff" stopOpacity="0.55" />
          <stop offset="0.45" stopColor="#3a8dff" stopOpacity="0.18" />
          <stop offset="1" stopColor="#3a8dff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="cr-glass" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1c3354" stopOpacity="0.95" />
          <stop offset="1" stopColor="#101e35" stopOpacity="0.95" />
        </linearGradient>
        <pattern id="cr-grid" width="2.5" height="2.5" patternUnits="userSpaceOnUse">
          <path d="M2.5 0H0V2.5" fill="none" stroke="#7cc4ff" strokeOpacity="0.06" strokeWidth="0.3" />
        </pattern>
        <linearGradient id="cr-art-shade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#040a16" stopOpacity="0.35" />
          <stop offset="0.5" stopColor="#040a16" stopOpacity="0.05" />
          <stop offset="1" stopColor="#040a16" stopOpacity="0.4" />
        </linearGradient>
        {Object.entries(RECT).map(([id, r]) => (
          <clipPath key={id} id={`cr-clip-${id}`}><rect x={r.x + 0.8} y={r.y + 0.8} width={r.w - 1.6} height={r.h - 1.6} rx={id === CORE ? 9 : 4} /></clipPath>
        ))}
        {ART.floor && (
          <pattern id="cr-floor-tex" width={FLOOR_TILE} height={FLOOR_TILE} patternUnits="userSpaceOnUse" x="0" y="0">
            <image href={ART.floor} width={FLOOR_TILE} height={FLOOR_TILE} preserveAspectRatio="none" />
          </pattern>
        )}
        <clipPath id="cr-clip-hull"><rect x="-3.5" y="-3.5" width={WIDTH * U + 7} height={HEIGHT * U + 7} rx="10" /></clipPath>
      </defs>

      {/* hull */}
      <rect className="cr-hull" x="-3.5" y="-3.5" width={WIDTH * U + 7} height={HEIGHT * U + 7} rx="10" />
      {ART.floor && !SHIP && <rect x="-3.5" y="-3.5" width={WIDTH * U + 7} height={HEIGHT * U + 7} rx="10" fill="url(#cr-floor-tex)" className="cr-floor-art" />}
      {SHIP && <image href={SHIP} x="0" y="0" width={WIDTH * U} height={HEIGHT * U} preserveAspectRatio="none" clipPath="url(#cr-clip-hull)" pointerEvents="none" />}

      {/* corridor plates */}
      <g className={`cr-floor ${ART.floor ? 'has-art' : ''}`}>
        {CELLS.map((c) => {
          const r = rowOf(c);
          const col = colOf(c);
          const reach = reachCells?.has(c);
          return (
            <rect
              key={c}
              x={col * U + 0.6}
              y={r * U + 0.6}
              width={U - 1.2}
              height={U - 1.2}
              rx="1.6"
              className={`cr-plate ${reach ? 'is-reach' : ''} ${preview === c ? 'is-preview' : ''}`}
              style={reach ? { '--d': `${(targets.cells[c].length - 1) * 40}ms` } : undefined}
              onPointerEnter={reach ? (e) => e.pointerType === 'mouse' && setHover(c) : undefined}
              onPointerLeave={reach ? () => setHover(null) : undefined}
              onClick={reach ? (e) => pick(c, e) : undefined}
            />
          );
        })}
      </g>

      {/* modules and the core */}
      {Object.entries(RECT).map(([id, r]) => {
        const isCore = id === CORE;
        const reach = reachAreas?.has(id);
        const cls = `cr-area ${shownTube && TUBES[shownTube] === id ? 'is-tube-end' : ''} ${isCore ? 'is-core' : ''} ${reach ? 'is-reach' : ''} ${preview === id ? 'is-preview' : ''} ${focus === id ? 'is-focus' : ''} ${myPos === id ? 'is-here' : ''}`;
        return (
          <g
            key={id}
            id={`cr-area-${id}`}
            className={cls}
            onPointerEnter={reach ? (e) => e.pointerType === 'mouse' && setHover(id) : undefined}
            onPointerLeave={reach ? () => setHover(null) : undefined}
            onClick={reach ? (e) => pick(id, e) : undefined}
            role={reach ? 'button' : undefined}
            aria-label={reach ? `Aller ${ROOM_INFO[id].in}` : undefined}
          >
            {isCore ? (
              <>
                {!SHIP && <rect x={r.x + 1} y={r.y + 1} width={r.w - 2} height={r.h - 2} rx="9" className="cr-area__shell" />}
                {!SHIP && ART[id] && <image href={ART[id]} x={r.x} y={r.y} width={r.w} height={r.h} preserveAspectRatio="xMidYMid slice" clipPath={`url(#cr-clip-${id})`} />}
                {!SHIP && <circle cx={r.x + r.w / 2} cy={r.y + r.h / 2} r={r.w / 2 - 1} fill="url(#cr-core-glow)" className="cr-core__glow" />}
                {!SHIP && <g className="cr-core__rings" style={{ transformOrigin: `${r.x + r.w / 2}px ${r.y + r.h / 2}px` }}>
                  <circle cx={r.x + r.w / 2} cy={r.y + r.h / 2} r="19" fill="none" strokeDasharray="3 2.2" />
                  <circle cx={r.x + r.w / 2} cy={r.y + r.h / 2} r="9" fill="none" strokeDasharray="1.2 1.6" />
                </g>}
                {!SHIP && !ART[id] && <g transform={`translate(${r.x + r.w / 2 - 5} ${r.y + r.h / 2 - 5}) scale(${10 / 24})`} className="cr-core__glyph"><Glyph name="core" bare strokeWidth={1.4} /></g>}
                <rect x={r.x + 1} y={r.y + 1} width={r.w - 2} height={r.h - 2} rx="9" className="cr-area__rim" />
                <Label r={r} text="NOYAU" core />
              </>
            ) : (
              <>
                {!SHIP && <rect x={r.x + 0.8} y={r.y + 0.8} width={r.w - 1.6} height={r.h - 1.6} rx="4" className="cr-area__shell" />}
                {SHIP ? null : ART[id] ? (
                  <>
                    <image href={ART[id]} x={r.x} y={r.y} width={r.w} height={r.h} preserveAspectRatio="xMidYMid slice" clipPath={`url(#cr-clip-${id})`} />
                    <rect x={r.x + 0.8} y={r.y + 0.8} width={r.w - 1.6} height={r.h - 1.6} rx="4" fill="url(#cr-art-shade)" pointerEvents="none" />
                  </>
                ) : (
                  <>
                    <rect x={r.x + 0.8} y={r.y + 0.8} width={r.w - 1.6} height={r.h - 1.6} rx="4" fill="url(#cr-grid)" pointerEvents="none" />
                    <g transform={`translate(${r.x + r.w / 2 - 11} ${r.y + r.h / 2 - 9} ) scale(${22 / 24})`} className="cr-area__mark"><Glyph name={id} bare strokeWidth={1.2} /></g>
                  </>
                )}
                <rect x={r.x + 0.8} y={r.y + 0.8} width={r.w - 1.6} height={r.h - 1.6} rx="4" className="cr-area__rim" />
                <Label r={r} text={ROOM_INFO[id].short.toUpperCase()} />
              </>
            )}
          </g>
        );
      })}

      {/* doors */}
      <g className="cr-doors">
        {DOORS.map((d) => <line key={d.key} x1={d.x1} y1={d.y1} x2={d.x2} y2={d.y2} className={reachAreas?.has(d.id) ? 'is-reach' : ''} />)}
      </g>

      {/* maintenance tubes */}
      {Object.keys(TUBES).map((id) => {
        const at = tubeSpot(id);
        const live = tube && id === v.pawns[meP?.suspect];
        return (
          <g
            key={id}
            className={`cr-tube ${live ? 'is-live' : ''} ${shownTube === id ? 'is-shown' : ''}`}
            transform={`translate(${at.x - 4} ${at.y - 4})`}
            onPointerEnter={(e) => e.pointerType === 'mouse' && setTubeHover(id)}
            onPointerLeave={(e) => e.pointerType === 'mouse' && setTubeHover((h) => (h === id ? null : h))}
            onClick={live ? onTube : () => setTubeHover((h) => (h === id ? null : id))}
            role="button"
            aria-label={live ? `Prendre le tube vers ${ROOM_INFO[tube].name}` : `Tube de maintenance vers ${ROOM_INFO[TUBES[id]].name}`}
          >
            <title>{`Tube de maintenance → ${ROOM_INFO[TUBES[id]].name}`}</title>
            <rect x="-1" y="-1" width="10" height="10" rx="3" className="cr-tube__hit" />
            <g transform="scale(0.333)"><Glyph name="tube" bare strokeWidth={2} /></g>
          </g>
        );
      })}

      {/* weapons */}
      {WEAPONS.map((w) => <Weapon key={w} weapon={w} room={v.weapons[w]} />)}

      {/* the path previewed */}
      {previewPath && (
        <g className="cr-path" pointerEvents="none">
          <polyline points={previewPath.map((p) => `${p.x},${p.y}`).join(' ')} />
          <g transform={`translate(${previewPath.at(-1).x} ${previewPath.at(-1).y})`} opacity="0.6"><g transform={`scale(${PAWN})`}><Insignia suspect={meP.suspect} bare /></g></g>
        </g>
      )}

      {/* pawns */}
      {SUSPECTS.map((s) => {
        const owner = players.find((p) => p.suspect === s);
        return (
          <Pawn
            key={s}
            suspect={s}
            at={spotOf(v.pawns[s], s)}
            move={moves[s]}
            me={owner?.id === me}
            active={!!owner && owner.id === activeId && v.status === 'playing'}
            eliminated={owner?.eliminated}
            ghost={!owner}
          />
        );
      })}

      {/* where a tube leads (over the pawns) */}
      {shownTube && <TubeHint from={shownTube} />}
    </svg>
  );
}
