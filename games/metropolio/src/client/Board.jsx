// The board, in CSS 3D: a square plane tilted away from the player, with standing pawns and
// buildings (billboards that face the camera) and two dice thrown on it.
//
// The camera: a wide view of the whole board by default. The player pinches, drags, scrolls
// and turns the board a quarter at a time (the far side comes to the front, every name stays
// upright); the game moves the camera to the action (`shot`) and back to the wide view.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, animate, motion, useMotionValue, useTransform } from 'motion/react';
import { BOARD_SIZE, JAIL, PARK, SPACES, TOWER } from '../engine/board.js';
import { haptic, sound } from '@bgio/ui/lib/feedback.js';
import { City, DeckArt, House, Pawn, PawnBadge, SpaceArt, Tower } from './art.jsx';
import { GROUP_COLORS, shortName } from './theme.js';
import { money } from './i18n.js';

// Board units: the plane is S × S, corners C × C, the other spaces W × C.
export const S = 1000;
export const C = 130;
export const W = (S - 2 * C) / 9;
export const STEP_S = 0.17; // a hop from space to space (the server waits 170 ms per space)
export const DICE_S = 1.35; // a throw, until both dice rest (the server waits 1.4 s before the walk)
const TILT = 48;
const BAND = 26; // the district band along the inner edge of a lot
const MAX_ZOOM = 4;

/** Where a space lies on the plane, and which side of the board it is on. */
export function cellRect(i) {
  if (i === 0) return { x: S - C, y: S - C, w: C, h: C, side: 'corner' };
  if (i < 10) return { x: S - C - i * W, y: S - C, w: W, h: C, side: 'bottom' };
  if (i === 10) return { x: 0, y: S - C, w: C, h: C, side: 'corner' };
  if (i < 20) return { x: 0, y: S - C - (i - 10) * W, w: C, h: W, side: 'left' };
  if (i === 20) return { x: 0, y: 0, w: C, h: C, side: 'corner' };
  if (i < 30) return { x: C + (i - 21) * W, y: 0, w: W, h: C, side: 'top' };
  if (i === 30) return { x: S - C, y: 0, w: C, h: C, side: 'corner' };
  return { x: S - C, y: C + (i - 31) * W, w: C, h: W, side: 'right' };
}
export const centerOf = (i) => { const r = cellRect(i); return { x: r.x + r.w / 2, y: r.y + r.h / 2 }; };

/** A point of the board turned by `q` quarter turns around its centre (CSS rotateZ: clockwise). */
function turn(p, q) {
  const x = p.x - S / 2;
  const y = p.y - S / 2;
  const [a, b] = [[x, y], [-y, x], [-x, -y], [y, -x]][((q % 4) + 4) % 4];
  return { x: a + S / 2, y: b + S / 2 };
}

/** Where a pawn stands on a space: on its outer edge, so its name stays readable; side by side
 * along the edge when several share it. */
function spotOf(i, slot, count, jailed) {
  const r = cellRect(i);
  const c = centerOf(i);
  if (i === JAIL) {
    // Inside the cell for the frozen, on the pavement for the visitors.
    return jailed ? { x: c.x + 16 + (slot % 2) * 24, y: c.y - 26 + Math.floor(slot / 2) * 22 } : { x: 16 + slot * 19, y: r.y + r.h - 10 };
  }
  const off = (slot - (count - 1) / 2) * (count > 3 ? 15 : 22);
  switch (r.side) {
    case 'bottom': return { x: c.x + off * 0.8, y: r.y + r.h - 12 };
    case 'top': return { x: c.x + off * 0.8, y: r.y + 44 };
    case 'left': return { x: r.x + 34 + off * 0.5, y: c.y + 18 + off * 0.4 };
    case 'right': return { x: r.x + r.w - 34 + off * 0.5, y: c.y + 18 + off * 0.4 };
    default: return { x: c.x + off, y: c.y + 40 };
  }
}

/** The path of a walk, space by space. */
function pathOf(walk) {
  const out = [];
  for (let k = 1; k <= walk.steps; k++) out.push(((walk.back ? walk.from - k : walk.from + k) % BOARD_SIZE + BOARD_SIZE) % BOARD_SIZE);
  return out;
}

// The camera stands this far from the board (in board units): the distortion stays the same at
// any scale, the perspective distance growing with it.
const PERSPECTIVE = 1500;
/** The tilted board seen at scale 1: its top and bottom from the centre, and its near width. */
function project(rad) {
  const half = S / 2;
  const z = half * Math.sin(rad);
  const near = PERSPECTIVE / (PERSPECTIVE - z);
  const far = PERSPECTIVE / (PERSPECTIVE + z);
  return { top: -half * Math.cos(rad) * far, bottom: half * Math.cos(rad) * near, width: S * near };
}
/** The largest scale at which the whole board fits the stage. */
function fitOf(w, h, rad) {
  const p = project(rad);
  return Math.min((h * 0.94) / (p.bottom - p.top), (w * 0.96) / p.width);
}
/** The scale at which the tilted board is a little taller than the stage. */
function coverOf(h, rad) {
  const p = project(rad);
  return (h * 1.08) / (p.bottom - p.top);
}
/** Where a point of the board at `y` lands on screen (from the stage centre), the camera on `fy`. */
function screenY(y, fy, scale, rad) {
  const u = y - fy;
  return (scale * u * Math.cos(rad) * PERSPECTIVE) / (PERSPECTIVE - u * Math.sin(rad));
}
/** The camera's row: as close to `target` as it can be while the board still fills the stage
 * (or, when it cannot fill it, while it stays whole on the stage). */
function focusY(target, scale, rad, h) {
  const solve = (ok) => { let lo = 0; let hi = S; for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; if (ok(m)) hi = m; else lo = m; } return hi; };
  const min = solve((fy) => screenY(0, fy, scale, rad) <= -h / 2);
  const max = S - solve((d) => screenY(S, S - d, scale, rad) >= h / 2);
  return min > max ? Math.min(min, Math.max(max, target)) : Math.min(max, Math.max(min, target));
}
/** Centres the projected board vertically (its near half looks bigger). */
const liftOf = (scale, rad) => { const p = project(rad); return (-(p.top + p.bottom) / 2) * scale; };
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
/** The deed opened next to its space: the same size for every space. */
export const deedSize = (w) => (w < 700 ? { w: 214, h: 292 } : { w: 280, h: 392 });
// The camera's springs: natural frequency, damping ratio.
const SPRINGS = { soft: [6.2, 1], wheel: [17, 1], turn: [7.5, 0.92] };

function useSize(ref) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return size;
}

// ---------------------------------------------------------------------------

/** A pawn on the board: it walks the path of `walk`, or flies when it is moved otherwise. */
function BoardPawn({ player, spot, walk, slotOf, depth, me }) {
  const x = useMotionValue(spot.x);
  const y = useMotionValue(spot.y);
  const hop = useMotionValue(0);
  const squash = useMotionValue(1);
  const shown = useRef(spot);
  const lastWalk = useRef(walk?.id ?? null);
  useEffect(() => {
    const isWalk = walk && walk.playerId === player.id && walk.id !== lastWalk.current;
    if (walk?.playerId === player.id) lastWalk.current = walk.id;
    if (isWalk) {
      const cells = pathOf(walk);
      const xs = [shown.current.x];
      const ys = [shown.current.y];
      cells.forEach((cell, k) => {
        const p = k === cells.length - 1 ? spot : slotOf(cell);
        xs.push(p.x);
        ys.push(p.y);
      });
      const duration = cells.length * STEP_S;
      // After a throw, the pawn sets off once the dice rest.
      const delay = walk.dice ? DICE_S : 0;
      animate(x, xs, { duration, delay, ease: 'linear' });
      animate(y, ys, { duration, delay, ease: 'linear' });
      animate(hop, [0, -34, 0], { duration: STEP_S, delay, repeat: cells.length - 1, ease: ['easeOut', 'easeIn'] });
      // Lands with a squash, and settles.
      animate(squash, [1, 1, 0.72, 1.12, 1], { duration: duration + 0.35, delay, times: [0, duration / (duration + 0.35), (duration + 0.08) / (duration + 0.35), (duration + 0.2) / (duration + 0.35), 1] });
      cells.forEach((_, k) => sound('metStep', delay + k * STEP_S + STEP_S * 0.9));
    } else if (shown.current.x !== spot.x || shown.current.y !== spot.y) {
      const far = Math.hypot(spot.x - shown.current.x, spot.y - shown.current.y) > 160;
      const t = { duration: far ? 0.85 : 0.3, ease: [0.3, 0.7, 0.3, 1] };
      animate(x, spot.x, t);
      animate(y, spot.y, t);
      if (far) {
        animate(hop, [0, -160, 0], { duration: 0.85, ease: ['easeOut', 'easeIn'] });
        animate(squash, [1, 1.1, 1, 0.7, 1.1, 1], { duration: 1.15, times: [0, 0.3, 0.7, 0.78, 0.9, 1] });
      }
    }
    shown.current = spot;
  }, [spot.x, spot.y, walk?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const z = useTransform(y, () => Math.round(depth(x.get(), y.get())));
  const scaleX = useTransform(squash, (s) => 2 - s);
  return (
    <motion.div
      className={`mt-pawn${player.isTurn ? ' is-turn' : ''}${me ? ' is-me' : ''}`}
      style={{ x, y, zIndex: z }}
      exit={{ opacity: 0, transition: { duration: 1.1 } }}
    >
      <motion.div className="mt-pawn__hop" style={{ y: hop }}>
        <div className="mt-pawn__stand">
          {player.isTurn && <span className="mt-pawn__halo" style={{ '--c': player.color }} />}
          {me && player.isTurn && <span className="mt-pawn__beam" style={{ '--c': player.color }} aria-hidden />}
          <motion.div className="mt-pawn__body" style={{ scaleY: squash, scaleX }} exit={{ rotate: [0, -12, 70], y: [0, -30, 40], scale: [1, 1.2, 0.2], filter: ['brightness(1)', 'brightness(2.2)', 'brightness(0.4)'], transition: { duration: 1.1, ease: 'easeIn' } }}>
            <Pawn kind={player.pawn} color={player.color} size={34} frozen={player.jailed} />
          </motion.div>
          {player.jailed && <span className="mt-pawn__ice" aria-hidden />}
          {me && <span className="mt-pawn__me" style={{ '--c': player.color }}>Vous</span>}
        </div>
      </motion.div>
    </motion.div>
  );
}

/** The houses or the tower standing on a space, along its inner band. */
function Buildings({ index, houses, ghost }) {
  const r = cellRect(index);
  const band = { bottom: [r.x + r.w / 2, r.y + 20], top: [r.x + r.w / 2, r.y + r.h - 4], left: [r.x + r.w - 4, r.y + r.h / 2], right: [r.x + 20, r.y + r.h / 2] }[r.side];
  const along = r.side === 'bottom' || r.side === 'top';
  const items = houses === TOWER ? ['tower'] : Array.from({ length: houses }, (_, k) => `h${k}`);
  if (ghost) items.push(houses === TOWER - 1 ? 'ghost-tower' : `ghost${houses}`);
  const n = items.length;
  return (
    <AnimatePresence>
      {items.map((key, k) => {
        const off = (k - (n - 1) / 2) * (along ? 17 : 15);
        const x = band[0] + (along ? off : 0);
        const y = band[1] + (along ? 0 : off);
        const isTower = key.includes('tower');
        const isGhost = key.startsWith('ghost');
        return (
          <motion.div
            key={key}
            className={`mt-building${isTower ? ' is-tower' : ''}${isGhost ? ' is-ghost' : ''}`}
            style={{ left: x, top: y, zIndex: Math.round(y) }}
            initial={isGhost ? { opacity: 0 } : { scaleY: 0, scaleX: 0.6, z: 120, opacity: 0 }}
            animate={{ scaleY: 1, scaleX: 1, z: 0, opacity: 1 }}
            exit={{ scaleY: 0, scaleX: 1.4, opacity: 0, transition: { duration: 0.4, ease: 'easeIn' } }}
            transition={isGhost ? { duration: 0.2 } : { type: 'spring', bounce: 0.5, duration: 0.7, delay: k * 0.05 }}
          >
            <div className="mt-building__stand">{isTower ? <Tower color={GROUP_COLORS[SPACES[index].group]} /> : <House color={GROUP_COLORS[SPACES[index].group]} />}</div>
            {!isGhost && <span className="mt-building__dust" aria-hidden />}
          </motion.div>
        );
      })}
    </AnimatePresence>
  );
}

// ---------------------------------------------------------------------------
// Dice: two cubes thrown from the pawn of the player, bouncing and tumbling on the plane before
// they rest askew, the value on the face that looks up. Lit from the top left: each face is
// shaded by its final orientation.
// ---------------------------------------------------------------------------

const HALF = 26; // half the side of a die, in board units
// The turn that brings a face up (+Z of the board): rotateX, rotateY.
const FACE_TURN = { 1: [0, 0], 2: [0, -90], 3: [-90, 0], 4: [90, 0], 5: [0, 90], 6: [0, 180] };
const NORMALS = { 1: [0, 0, 1], 6: [0, 0, -1], 2: [1, 0, 0], 5: [-1, 0, 0], 3: [0, -1, 0], 4: [0, 1, 0] };
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const LIGHT = (() => { const l = [-0.45, 0.35, 0.82]; const n = Math.hypot(...l); return l.map((x) => x / n); })();
const RAD = Math.PI / 180;
const rotX = ([x, y, z], a) => [x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
const rotY = ([x, y, z], a) => [x * Math.cos(a) + z * Math.sin(a), y, -x * Math.sin(a) + z * Math.cos(a)];
const rotZ = ([x, y, z], a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), z];
/** How dark each face is, the die resting with `value` up, turned by `yaw`, the board by `quarter`. */
function shades(value, yaw, quarter) {
  const [ax, ay] = FACE_TURN[value];
  const out = {};
  for (const [f, n] of Object.entries(NORMALS)) {
    const w = rotZ(rotX(rotY(n, ay * RAD), ax * RAD), (yaw + quarter * 90) * RAD);
    const lit = Math.max(0, w[0] * LIGHT[0] + w[1] * LIGHT[1] + w[2] * LIGHT[2]);
    out[f] = 0.5 * (1 - lit);
  }
  return out;
}

function DieFaces({ shade }) {
  return (
    <>
      <span className="mt-die__core is-x" /><span className="mt-die__core is-y" /><span className="mt-die__core is-z" />
      {[1, 6, 2, 5, 3, 4].map((f) => (
        <div key={f} className={`mt-die__face mt-die__face--${f}`} style={{ '--dark': shade?.[f] ?? 0.12 }}>
          {Array.from({ length: 9 }, (_, k) => <span key={k} className={PIPS[f].includes(k) ? 'is-pip' : ''} />)}
        </div>
      ))}
    </>
  );
}

/** One die: `rest` where it lies, `from` where it was thrown, `throwId` a new value per throw. */
function Die({ value, rest, from, yaw, throwId, delay, quarter, onLand }) {
  const [ax, ay] = FACE_TURN[value];
  const x = useMotionValue(rest.x);
  const y = useMotionValue(rest.y);
  const z = useMotionValue(HALF);
  const rx = useMotionValue(ax);
  const ry = useMotionValue(ay);
  const rz = useMotionValue(yaw);
  const shadowScale = useTransform(z, [HALF, 200], [1, 0.45]);
  const shadowOpacity = useTransform(z, [HALF, 200], [0.5, 0.12]);
  const first = useRef(true);
  const flying = useRef(false);
  // A value shown without a throw (a reconnection): the die simply lies on it.
  useEffect(() => {
    if (flying.current) return;
    x.set(rest.x); y.set(rest.y); z.set(HALF); rx.set(ax); ry.set(ay); rz.set(yaw);
  }, [value, yaw, rest.x, rest.y]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (first.current) { first.current = false; if (!throwId) return; }
    const d = 1.25;
    const t = { duration: d, delay };
    animate(x, [from.x, rest.x], { ...t, ease: [0.12, 0.62, 0.3, 1] });
    animate(y, [from.y, rest.y], { ...t, ease: [0.12, 0.62, 0.3, 1] });
    animate(z, [210, HALF, 110, HALF, 50, HALF, 18 + HALF, HALF], { ...t, times: [0, 0.3, 0.46, 0.6, 0.72, 0.82, 0.9, 1], ease: ['easeIn', 'easeOut', 'easeIn', 'easeOut', 'easeIn', 'easeOut', 'easeIn'] });
    const spin = (k) => 360 * k * (Math.random() < 0.5 ? -1 : 1);
    animate(rx, [ax + spin(3), ax], { ...t, ease: [0.2, 0.7, 0.35, 1] });
    animate(ry, [ay + spin(2), ay], { ...t, ease: [0.2, 0.7, 0.35, 1] });
    animate(rz, [yaw + spin(1) * 0.6, yaw], { ...t, ease: [0.2, 0.7, 0.35, 1] });
    [0.3, 0.6, 0.82].forEach((k, n) => sound('metBounce', delay + d * k + n * 0.004));
    flying.current = true;
    const end = setTimeout(() => { flying.current = false; onLand?.(); }, (delay + d) * 1000);
    return () => { clearTimeout(end); flying.current = false; };
  }, [throwId]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <motion.span className="mt-die__shadow" style={{ x, y, scale: shadowScale, opacity: shadowOpacity }} />
      <motion.div className="mt-die" style={{ x, y, z, rotate: rz, rotateX: rx, rotateY: ry }}>
        <DieFaces shade={shades(value, yaw, quarter)} />
      </motion.div>
    </>
  );
}

const REST = [{ x: 452, y: 612 }, { x: 552, y: 628 }]; // where the dice rest, in view units

function Dice({ dice, rollId, from, quarter, onLanded, showSum }) {
  const throws = useRef({ id: rollId, n: 0, quarter, yaw: [-18, 23] });
  if (throws.current.id !== rollId) {
    throws.current = { id: rollId, n: throws.current.n + 1, quarter, yaw: [Math.round(Math.random() * 70 - 35), Math.round(Math.random() * 70 - 35)] };
  }
  const { n, yaw } = throws.current;
  const [landedOn, setLandedOn] = useState(0); // the throw whose total is shown
  useEffect(() => { if (n > 0) sound('metThrow'); }, [n]);
  useEffect(() => {
    if (!landedOn) return undefined;
    const t = setTimeout(() => setLandedOn(0), 1700);
    return () => clearTimeout(t);
  }, [landedOn]);
  const label = landedOn === n && n > 0;
  // The total is drawn flat over the board (showSum), anchored here.
  useEffect(() => { showSum?.(label && dice ? { n, dice } : null); }, [label, n]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!dice) return null;
  // Rest spots follow the camera's turn at the time of the throw, so the dice land facing the player.
  const rest = REST.map((p) => turn(p, -throws.current.quarter));
  const mid = { x: (rest[0].x + rest[1].x) / 2, y: (rest[0].y + rest[1].y) / 2 };
  const isDouble = dice[0] === dice[1];
  const start = from ?? turn({ x: S / 2, y: S - 60 }, -quarter);
  return (
    <>
      {[0, 1].map((k) => (
        <Die
          key={k}
          value={dice[k]}
          rest={rest[k]}
          from={{ x: start.x + (k ? 18 : -18), y: start.y }}
          yaw={yaw[k]}
          throwId={n}
          delay={k * 0.06}
          quarter={quarter}
          onLand={k === 1 ? () => { setLandedOn(n); haptic('thud'); onLanded?.(dice); } : undefined}
        />
      ))}
      <span className="mt-anchor" data-anchor="dice" style={{ left: mid.x, top: mid.y }} />
      {label && isDouble && <span key={`ring${n}`} className="mt-dicering" style={{ left: mid.x, top: mid.y }} />}
    </>
  );
}

/** A pair of dice for a tray (the player's hand): flat CSS cubes turning idly. */
export function HandDice({ shake }) {
  return (
    <span className={`mt-hand${shake ? ' is-shake' : ''}`} aria-hidden>
      {[0, 1].map((k) => <span key={k} className="mt-hand__die" style={{ '--k': k }}><DieFaces /></span>)}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Flat labels pinned on a space: they follow it on screen as the camera moves.
// ---------------------------------------------------------------------------

/** Positions its child over the space `index` (top centre), every frame, without React. */
export function Pinned({ index, anchor, root, className = '', children, lift = 0 }) {
  const ref = useRef(null);
  useEffect(() => {
    let raf;
    const tick = () => {
      const el = ref.current;
      const cell = root.current?.querySelector(anchor ?? `[data-cell="${index}"]`);
      const box = root.current?.getBoundingClientRect();
      if (el && cell && box) {
        const r = cell.getBoundingClientRect();
        // Kept on the stage, clear of its edges.
        const x = Math.min(box.width - 70, Math.max(70, r.left - box.left + r.width / 2));
        const y = Math.min(box.height - 10, Math.max(60, r.top - box.top + r.height * 0.35 - lift));
        el.style.transform = `translate(${x}px, ${y}px)`;
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [index, anchor, root, lift]);
  return <div ref={ref} className={`mt-pin ${className}`}>{children}</div>;
}

// ---------------------------------------------------------------------------

const ICONS = {
  left: <path d="M9 7H5V3M5.5 7A8 8 0 1 1 4 12" />,
  right: <path d="M15 7h4V3M18.5 7A8 8 0 1 0 20 12" />,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  wide: <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />,
};
const CamIcon = ({ name }) => <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{ICONS[name]}</svg>;

/**
 * `players`: view players with `color`, `pawn`, `isTurn`. `shot`: `{ key, index }`, where the
 * game wants the camera (index null: the wide view); a new key moves it.
 * `hot`: spaces to light up (others are dimmed), `picked`: spaces chosen (a trade), `ghost`: a
 * space where a house is about to be built, `glow`: spaces that celebrate (a district just
 * completed), `reach`: Map of the spaces the dice may reach, `{ odds, rent }`.
 * `stakes`: Map of the lands of a trade, 'get' or 'give' (for me).
 * `pins`: flat labels on spaces, `{ id, index, node }`. `loupe(i)`: what the magnifier shows.
 * `onCell(index, rect)`: a tap on a space.
 */
export default function Board({ v, players, walk, shot, focusCell, hot, picked, stakes, ghost, glow, reach, landing, onCell, rollId, rollerId, colorOf, insetTop = 0, insetLeft = 0, me, pins = [], loupe, onDiceLanded }) {
  const root = useRef(null);
  const stage = useRef(null);
  const size = useSize(stage);
  // The top of the stage is under the players' strip: the camera frames what lies below it.
  const w = size.w;
  const h = Math.max(0, size.h - insetTop);
  // A tall stage (a phone held upright) looks at the board from higher up.
  const tilt = h > w * 1.25 ? 30 : TILT;
  const rad = (tilt * Math.PI) / 180;
  const fit = w && h ? fitOf(w, h, rad) : 0.4;
  const small = w < 700;

  const [quarter, setQuarter] = useState(0); // quarter turns, not wrapped: the turn animates the short way
  const quarterRef = useRef(quarter);
  quarterRef.current = quarter;
  const [live, setLive] = useState(false); // a gesture is moving the camera
  const [zoomed, setZoomed] = useState(false);
  const view = (p) => turn(p, quarter);
  const unview = (p) => turn(p, -quarter);

  // ---- the camera: `camRef` is where it goes (the board point at the centre, the zoom); springs
  // carry the shown camera there, frame by frame, written straight to the styles (no re-render).
  const camRef = useRef({ zoom: 1, x: S / 2, y: S / 2 });
  const boardEl = useRef(null);
  const perspEl = useRef(null);
  const geo = useRef(null);
  geo.current = { fit, tilt, rad, insetTop };
  const anim = useRef({ cur: { zoom: 1, x: S / 2, y: S / 2, deg: 0 }, vel: { zoom: 0, x: 0, y: 0, deg: 0 }, raf: 0, last: 0, spring: 'soft', rot: null });
  const paint = () => {
    const el = boardEl.current;
    if (!el) return;
    const g = geo.current;
    const c = anim.current.cur;
    const lift = liftOf(g.fit, g.rad) * clamp(1 - (c.zoom - 1) * 1.5, 0, 1);
    el.style.transform = `translate(-50%, -50%) translateY(${lift + g.insetTop / 2}px) scale3d(${g.fit}, ${g.fit}, ${g.fit}) rotateX(${g.tilt}deg) scale3d(${c.zoom}, ${c.zoom}, ${c.zoom}) rotateZ(${c.deg}deg) translate(${S / 2 - c.x}px, ${S / 2 - c.y}px)`;
    const rot = `${c.deg.toFixed(2)}deg`;
    if (rot !== anim.current.rot) { anim.current.rot = rot; el.style.setProperty('--rot', rot); }
    if (perspEl.current) perspEl.current.style.perspective = `${PERSPECTIVE * g.fit * c.zoom}px`;
  };
  const step = (now) => {
    const a = anim.current;
    const dt = a.last ? Math.min(1 / 30, (now - a.last) / 1000) : 1 / 60;
    a.last = now;
    const target = { ...camRef.current, deg: quarterRef.current * 90 };
    let moving = false;
    for (const k of ['zoom', 'x', 'y', 'deg']) {
      const [w0, z] = SPRINGS[k === 'deg' ? 'turn' : a.spring];
      a.vel[k] += (w0 * w0 * (target[k] - a.cur[k]) - 2 * z * w0 * a.vel[k]) * dt;
      a.cur[k] += a.vel[k] * dt;
      const eps = k === 'zoom' ? 0.0004 : 0.04;
      if (Math.abs(target[k] - a.cur[k]) > eps || Math.abs(a.vel[k]) > eps * 8) moving = true;
      else { a.cur[k] = target[k]; a.vel[k] = 0; }
    }
    paint();
    if (moving) a.raf = requestAnimationFrame(step);
    else { a.raf = 0; a.last = 0; }
  };
  const kick = () => { if (!anim.current.raf) anim.current.raf = requestAnimationFrame(step); };
  useEffect(() => () => { cancelAnimationFrame(anim.current.raf); anim.current.raf = 0; anim.current.last = 0; }, []);
  /** Sends the camera to `c`: 'soft' (a shot), 'wheel' (quick), 'jump' (a finger on the board). */
  const setCam = (c, how = 'soft') => {
    camRef.current = c;
    setZoomed(c.zoom > 1.04);
    const a = anim.current;
    if (how === 'jump') {
      Object.assign(a.cur, { zoom: c.zoom, x: c.x, y: c.y });
      Object.assign(a.vel, { zoom: 0, x: 0, y: 0 });
      paint();
      if (a.cur.deg !== quarterRef.current * 90) kick();
      return;
    }
    a.spring = how;
    kick();
  };
  // A new size or tilt: the board is redrawn at once.
  useLayoutEffect(() => { paint(); });
  useEffect(() => { kick(); }, [quarter]); // eslint-disable-line react-hooks/exhaustive-deps

  /** The camera on a space. `deed`: its deed opens on its right, the pair centred on the stage. */
  const frameOn = (index, deed) => {
    const t = view(centerOf(index));
    if (deed) {
      const zoom = small ? 2.1 : 1.65;
      const scale = fit * zoom;
      const card = deedSize(w).w;
      // The space sits left of the centre, the card on its right.
      // (Left of the stage, `insetLeft` is covered: the pair is centred on what is left.)
      const sx = Math.max(insetLeft + (small ? 56 : 90), insetLeft + (w - insetLeft) / 2 - (card + 18) / 2);
      return { zoom, ...unview({ x: clamp(t.x + (w / 2 - sx) / scale, -300, S + 300), y: clamp(t.y, -300, S + 300) }) };
    }
    const zoom = small ? clamp(Math.max(w / (fit * 520), coverOf(h, rad) / fit), 1.6, 3.4) : 1.45;
    const scale = fit * zoom;
    const half = w / scale / 2;
    const x = half >= S / 2 ? S / 2 : clamp(t.x, half * 0.92, S - half * 0.92);
    return { zoom, ...unview({ x, y: focusY(t.y, scale, rad, h) }) };
  };
  const WIDE = { zoom: 1, x: S / 2, y: S / 2 };
  const lastShot = useRef(null);
  const beforeDeed = useRef(null); // where the camera was when a deed opened
  useEffect(() => {
    if (!shot || !w) return undefined;
    const prev = lastShot.current;
    lastShot.current = shot;
    if (shot.deed && !prev?.deed) beforeDeed.current = { ...camRef.current };
    const go = () => {
      if (shot.index != null) { setCam(frameOn(shot.index, shot.deed)); return; }
      // A deed closed: the camera goes back to where it was.
      if (prev?.deed && beforeDeed.current) { setCam(beforeDeed.current); beforeDeed.current = null; return; }
      // Back to the wide view, unless it was already asked for: the player may have moved since.
      if (prev && prev.index == null) return;
      setCam(WIDE);
    };
    if (!shot.delay) { go(); return undefined; }
    const t = setTimeout(go, shot.delay);
    return () => clearTimeout(t);
  }, [shot?.key, w > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- gestures: drag to look around, pinch or scroll to zoom --------------------------------
  const pointers = useRef(new Map());
  const gesture = useRef(null);
  const dragged = useRef(false);
  const cosT = Math.cos(rad);
  /** The view point under a screen point (from the stage's top left), the camera on `c`. */
  const pointAt = (px, py, c) => {
    const s = fit * c.zoom;
    const cv = view(c);
    return { x: cv.x + (px - w / 2) / s, y: cv.y + (py - insetTop - h / 2) / (s * cosT) };
  };
  const camFor = (q, px, py, zoom) => {
    const s = fit * zoom;
    const cv = { x: clamp(q.x - (px - w / 2) / s, 0, S), y: clamp(q.y - (py - insetTop - h / 2) / (s * cosT), 0, S) };
    return { zoom, ...unview(cv) };
  };
  const centroid = () => {
    const box = stage.current.getBoundingClientRect();
    const ps = [...pointers.current.values()];
    const x = ps.reduce((a, p) => a + p.x, 0) / ps.length - box.left;
    const y = ps.reduce((a, p) => a + p.y, 0) / ps.length - box.top;
    const dist = ps.length > 1 ? Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y) : 0;
    return { x, y, dist };
  };
  const startGesture = () => {
    const c = centroid();
    gesture.current = { q: pointAt(c.x, c.y, camRef.current), zoom: camRef.current.zoom, dist: c.dist, x: c.x, y: c.y, moved: gesture.current?.moved ?? false };
  };
  const onPointerDown = (e) => {
    if (e.button > 0) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 1) gesture.current = null;
    startGesture();
  };
  const onPointerMove = (e) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    let g = gesture.current;
    if (!g) return;
    const c = centroid();
    if (!g.moved) {
      if (Math.hypot(c.x - g.x, c.y - g.y) < 8 && pointers.current.size < 2) return;
      // The camera stops where it is shown, and follows the finger from there.
      const a = anim.current;
      camRef.current = { zoom: a.cur.zoom, x: a.cur.x, y: a.cur.y };
      startGesture();
      gesture.current.moved = true;
      setLive(true);
      stage.current.setPointerCapture?.(e.pointerId);
      g = gesture.current;
    }
    const zoom = pointers.current.size > 1 && g.dist ? clamp(g.zoom * (c.dist / g.dist), 1, MAX_ZOOM) : g.zoom;
    setCam(camFor(g.q, c.x, c.y, zoom), 'jump');
  };
  const onPointerUp = (e) => {
    if (!pointers.current.delete(e.pointerId)) return;
    if (pointers.current.size) { startGesture(); return; }
    if (gesture.current?.moved) {
      dragged.current = true;
      setTimeout(() => { dragged.current = false; }, 0);
      setLive(false);
      if (camRef.current.zoom < 1.08) setCam(WIDE);
    }
    gesture.current = null;
  };
  useEffect(() => {
    const el = stage.current;
    if (!el) return undefined;
    const onWheel = (e) => {
      e.preventDefault();
      const box = el.getBoundingClientRect();
      const px = e.clientX - box.left;
      const py = e.clientY - box.top;
      const c = camRef.current;
      const zoom = clamp(c.zoom * Math.exp(-clamp(e.deltaY, -120, 120) * 0.0018), 1, MAX_ZOOM);
      setCam(zoom < 1.04 ? WIDE : camFor(pointAt(px, py, c), px, py, zoom), 'wheel');
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  });
  const zoomBy = (k) => {
    const c = camRef.current;
    const zoom = clamp(c.zoom * k, 1, MAX_ZOOM);
    setCam(zoom < 1.04 ? WIDE : { ...c, zoom }, 'wheel');
  };
  const turnBy = (d) => { sound('metWhoosh'); haptic('light'); setQuarter((q) => q + d); };
  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest?.('input, textarea, select')) return;
      if (e.key === 'q' || e.key === 'Q') turnBy(-1);
      else if (e.key === 'e' || e.key === 'E') turnBy(1);
      else if (e.key === '+' || e.key === '=') zoomBy(1.3);
      else if (e.key === '-') zoomBy(1 / 1.3);
      else if (e.key === '0') setCam(WIDE);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // ---- the magnifier: hovering a space with a mouse shows it flat, big enough to read -----
  const [hover, setHover] = useState(null);
  const [sum, setSum] = useState(null); // the total of the dice that just landed
  const hoverAt = (e, i) => {
    if (e.pointerType !== 'mouse' || live || !loupe) return;
    const box = root.current.getBoundingClientRect();
    const r = e.currentTarget.getBoundingClientRect();
    setHover({ i, x: r.left - box.left + r.width / 2, y: r.top - box.top, below: r.top - box.top < 160 ? r.bottom - box.top : null });
  };

  const depth = (x, y) => view({ x, y }).y;
  const odd = Math.abs(quarter) % 2 === 1;

  const alive = players.filter((p) => !p.bankrupt);
  const slotOf = (id, pos, jailed) => {
    const here = alive.filter((p) => p.pos === pos && (pos !== JAIL || p.jailed === jailed));
    return spotOf(pos, Math.max(0, here.findIndex((p) => p.id === id)), here.length, jailed);
  };
  const roller = players.find((p) => p.id === rollerId);
  const throwFrom = roller ? slotOf(roller.id, roller.pos, roller.jailed) : null;

  return (
    <div ref={root} className={`mt-boardview${focusCell != null ? ' has-deed' : ''}`}>
      <div
        ref={stage}
        className={`mt-stage3d${live ? ' is-live' : ''}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={() => setHover(null)}
        onClickCapture={(e) => { if (dragged.current) { e.stopPropagation(); e.preventDefault(); } }}
      >
        <div ref={perspEl} className="mt-persp">
          <div ref={boardEl} className="mt-board" style={{ '--tilt': `${tilt}deg` }}>
            <div className="mt-board__rim" />
            <div className="mt-center" style={{ left: C, top: C, width: S - 2 * C, height: S - 2 * C }}>
              <div className="mt-center__turn">
                <City />
                <div className="mt-center__logo">Metropol<span>IO</span></div>
                <div className="mt-deck mt-deck--signal"><DeckArt deck="signal" size={34} /><span>Transmission</span></div>
                <div className="mt-deck mt-deck--civic"><DeckArt deck="civic" size={34} /><span>Fonds civique</span></div>
              </div>
            </div>

            {SPACES.map((space, i) => {
              const r = cellRect(i);
              const prop = v.props[i];
              const owner = prop?.owner ? players.find((p) => p.id === prop.owner) : null;
              const near = reach?.get(i);
              const classes = [
                'mt-cell', `mt-cell--${r.side}`, `mt-cell--${space.kind}`,
                hot && (hot.has(i) ? 'is-hot' : 'is-dim'),
                picked?.has(i) && 'is-picked',
                stakes?.has(i) && `is-${stakes.get(i)}`,
                owner && 'is-owned',
                prop?.mortgaged && 'is-mortgaged',
                landing === i && 'is-landing',
                focusCell === i && 'is-focus',
                glow?.has(i) && 'is-glow',
                near && (near.rent ? 'is-danger' : 'is-reach'),
              ].filter(Boolean).join(' ');
              // The band along the inner edge; the rest holds the name, kept upright whatever the turn.
              const lot = space.kind === 'lot';
              const b = !lot ? { x: 0, y: 0, w: r.w, h: r.h }
                : r.side === 'bottom' ? { x: 0, y: BAND, w: r.w, h: r.h - BAND }
                  : r.side === 'top' ? { x: 0, y: 0, w: r.w, h: r.h - BAND }
                    : r.side === 'left' ? { x: 0, y: 0, w: r.w - BAND, h: r.h }
                      : { x: BAND, y: 0, w: r.w - BAND, h: r.h };
              const band = r.side === 'bottom' ? { left: 0, top: 0, width: r.w, height: BAND }
                : r.side === 'top' ? { left: 0, bottom: 0, width: r.w, height: BAND }
                  : r.side === 'left' ? { right: 0, top: 0, width: BAND, height: r.h }
                    : { left: 0, top: 0, width: BAND, height: r.h };
              return (
                <button
                  key={i}
                  type="button"
                  className={classes}
                  style={{ left: r.x, top: r.y, width: r.w, height: r.h, '--band': lot ? GROUP_COLORS[space.group] : 'transparent', '--owner': owner ? colorOf(owner.seat) : 'transparent', '--odds': near?.odds ?? 0 }}
                  data-cell={i}
                  data-tone={stakes?.get(i)}
                  onClick={(e) => { e.stopPropagation(); setHover(null); onCell?.(i, e.currentTarget.getBoundingClientRect()); }}
                  onPointerEnter={(e) => hoverAt(e, i)}
                  onPointerLeave={() => setHover((x) => (x?.i === i ? null : x))}
                  aria-label={`${space.name}${owner ? `, à ${owner.nickname}` : ''}`}
                >
                  {lot && <span className="mt-cell__band" style={band} />}
                  <span
                    className="mt-cell__body"
                    style={{ left: b.x + b.w / 2, top: b.y + b.h / 2, width: odd ? b.h : b.w, height: odd ? b.w : b.h }}
                  >
                    <SpaceArt index={i} size={r.side === 'corner' ? 40 : 24} className="mt-cell__art" />
                    <span className={`mt-cell__name${shortName(i).length > 10 && r.side !== 'corner' ? ' is-long' : ''}`}>{r.side === 'corner' ? space.name : shortName(i)}</span>
                    {prop && !owner && <span className="mt-cell__price">{money(space.price)}</span>}
                    {space.kind === 'tax' && <span className="mt-cell__price">{money(space.amount)}</span>}
                    {i === PARK && v.potOption && <span className="mt-cell__pot">{v.pot ? money(v.pot) : 'Cagnotte vide'}</span>}
                    {i === 0 && <span className="mt-cell__price">+200 Ȼ</span>}
                    {owner && <span className="mt-cell__owner"><PawnBadge kind={owner.pawn} color={colorOf(owner.seat)} size={20} /></span>}
                    {prop?.mortgaged && <span className="mt-cell__lock" aria-hidden>⛓</span>}
                    {picked?.has(i) && <span className="mt-cell__tick" aria-hidden>✓</span>}
                  </span>
                </button>
              );
            })}

            {Object.entries(v.props).map(([i, prop]) => (prop.houses || ghost === Number(i)
              ? <Buildings key={`b${i}`} index={Number(i)} houses={prop.houses} ghost={ghost === Number(i)} />
              : null))}

            <Dice dice={v.dice} rollId={rollId} from={throwFrom} quarter={quarter} onLanded={onDiceLanded} showSum={setSum} />

            <AnimatePresence>
              {alive.map((p) => (
                <BoardPawn key={p.id} player={p} spot={slotOf(p.id, p.pos, p.jailed)} walk={walk} slotOf={(cell) => slotOf(p.id, cell, false)} depth={depth} me={p.id === me} />
              ))}
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* Flat labels on spaces: rents within reach, gains, buildings. */}
      <div className="mt-pins" aria-hidden>
        <AnimatePresence>
          {pins.map((p) => (
            <Pinned key={p.id} index={p.index} root={root}>{p.node}</Pinned>
          ))}
          {sum && (
            <Pinned key={`sum${sum.n}`} anchor='[data-anchor="dice"]' root={root} lift={30}>
              <motion.span className={`mt-dicesum${sum.dice[0] === sum.dice[1] ? ' is-double' : ''}`} initial={{ y: 24, scale: 0.4, opacity: 0 }} animate={{ y: -40, scale: 1, opacity: 1 }} exit={{ y: -70, opacity: 0, transition: { duration: 0.3 } }} transition={{ type: 'spring', bounce: 0.55, duration: 0.55 }}>
                {sum.dice[0] === sum.dice[1] ? `Double ! ${sum.dice[0] + sum.dice[1]}` : sum.dice[0] + sum.dice[1]}
              </motion.span>
            </Pinned>
          )}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {hover && loupe && (
          <motion.div
            key={hover.i}
            className={`mt-loupe${hover.below != null ? ' is-below' : ''}`}
            style={{ left: hover.x, top: hover.below ?? hover.y }}
            initial={{ opacity: 0, scale: 0.85, y: hover.below != null ? -6 : 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, transition: { duration: 0.1 } }}
            transition={{ type: 'spring', bounce: 0.3, duration: 0.3 }}
          >
            {loupe(hover.i)}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="mt-camctl" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="mt-camctl__btn" onClick={() => turnBy(-1)} aria-label="Tourner le plateau vers la gauche" title="Tourner (Q)"><CamIcon name="left" /></button>
        <button type="button" className="mt-camctl__btn" onClick={() => turnBy(1)} aria-label="Tourner le plateau vers la droite" title="Tourner (E)"><CamIcon name="right" /></button>
        <button type="button" className="mt-camctl__btn is-fine" onClick={() => zoomBy(1.35)} aria-label="Zoomer" title="Zoomer (+)"><CamIcon name="plus" /></button>
        <button type="button" className="mt-camctl__btn is-fine" onClick={() => zoomBy(1 / 1.35)} aria-label="Dézoomer" title="Dézoomer (−)"><CamIcon name="minus" /></button>
        <AnimatePresence>
          {zoomed && (
            <motion.button key="wide" type="button" className="mt-camctl__btn is-wide" onClick={() => setCam(WIDE)} aria-label="Tout le plateau" title="Tout le plateau (0)" initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.6 }}>
              <CamIcon name="wide" />
            </motion.button>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

