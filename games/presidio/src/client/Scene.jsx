// PresidIO 3D table: the council room of a palace, at dusk. A velvet table with a gilt rail, a
// seat per title around it, cards that fly from a hand to the trick and are swept aside.
// Everything is scripted (no physics): poses are targets, or short flights from a start time.
//
// Seat frame: each seat is a group on an ellipse, rotated so its local +z points away from the
// table centre. My seat (k = 0) is in front of the camera; my hand is in the 2D panel.

import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { rankOf } from '../engine/cards.js';
import { cardTexture, glowTexture, parquetTexture, velvetTexture, wallTexture } from './art.js';
import Chair, { useChairKit } from './Chairs.jsx';
import Decree from './Decree.jsx';
import { DECREE } from './titles.js';

const TABLE = { rx: 3.05, rz: 3.0 };
const FAN_AT = 0.63; // where the others hold their cards, as a share of the table's radius
const CARD = { w: 0.94, h: 1.316, r: 0.07 };
const FAN_SCALE = 0.6;
const TRICK = [0, 0.35]; // centre of the trick (x, z)
const DISCARD = [1.72, 1.3];
const DISCARD_SCALE = 0.72;
const MINE = [0, 0.5, 4.2]; // my cards come from below the screen
const THICK = 0.007;
const LAID = 1.12; // scale of a card in the trick

export const DEAL = { step: 62, fly: 340 };
export const FLY_MS = 430;
export const SWEEP = { wait: 720, fly: 420 };
/** The four cards of a rank, gathered before they are swept (the server waits for it). */
export const FOUR = { gather: 480, wait: 1700 };

const damp = (dt, k = 9) => 1 - Math.exp(-k * dt);
const ease = (t) => 1 - (1 - t) ** 3;
const clamp01 = (t) => Math.min(1, Math.max(0, t));
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return ((h >>> 0) % 1000) / 1000; };
const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
/** A card lying on the table: `yaw`, face up (flip 0) or down (flip 1). */
const lying = (yaw, flip = 0) => new THREE.Quaternion().setFromAxisAngle(Y, yaw)
  .multiply(new THREE.Quaternion().setFromAxisAngle(X, -Math.PI / 2))
  .multiply(new THREE.Quaternion().setFromAxisAngle(Y, flip * Math.PI));

/** Angle of seat `k` of `n` round the table (me = 0, in front of the camera). */
function seatAngle(k, n) {
  if (k === 0) return 0;
  const others = n - 1;
  if (others === 1) return Math.PI;
  // The next player sits to my left (-x), then around the far side.
  const spread = others === 2 ? 1.9 : Math.PI + (others > 4 ? 0.3 : -0.1);
  return Math.PI + spread / 2 - ((k - 1) * spread) / (others - 1);
}
const onTable = (angle, share) => [TABLE.rx * share * Math.sin(angle), TABLE.rz * share * Math.cos(angle)];

// ---------------------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------------------

function cardGeometry() {
  const { w, h, r } = CARD;
  const s = new THREE.Shape();
  s.moveTo(-w / 2 + r, -h / 2);
  s.lineTo(w / 2 - r, -h / 2); s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
  s.lineTo(w / 2, h / 2 - r); s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
  s.lineTo(-w / 2 + r, h / 2); s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
  s.lineTo(-w / 2, -h / 2 + r); s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
  const front = new THREE.ShapeGeometry(s, 5);
  const uv = front.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / w + 0.5, uv.getY(i) / h + 0.5);
  const back = front.clone().rotateY(Math.PI);
  return { front, back };
}

const faces = new Map();
/** One material per card, shared by every table. */
function faceMaterial(id) {
  if (!faces.has(id)) faces.set(id, new THREE.MeshStandardMaterial({ map: cardTexture(id), roughness: 0.55 }));
  return faces.get(id);
}

function useKit() {
  return useMemo(() => ({
    geo: cardGeometry(),
    plain: new THREE.MeshStandardMaterial({ color: '#f4ecd8', roughness: 0.6 }),
    glow: glowTexture(),
    glowGeo: new THREE.PlaneGeometry(1, 1),
    stackGeo: new THREE.BoxGeometry(CARD.w, 1, CARD.h),
    stackMat: new THREE.MeshStandardMaterial({ color: '#e9dfc6', roughness: 0.8 }),
  }), []);
}

/** A card: `id`, or null for a card only seen from behind. */
function Card({ kit, id, ghost, cast = true }) {
  const material = useMemo(() => {
    if (!id) return kit.plain;
    if (!ghost) return faceMaterial(id);
    const m = faceMaterial(id).clone();
    Object.assign(m, { transparent: true, opacity: 0.9, emissive: new THREE.Color('#d8b25a'), emissiveIntensity: 0.2 });
    return m;
  }, [id, ghost, kit]);
  return (
    <>
      <mesh geometry={kit.geo.front} material={material} castShadow={cast && !ghost} />
      {!ghost && <mesh geometry={kit.geo.back} material={faceMaterial('back')} castShadow={cast} />}
    </>
  );
}

/** Where card `j` of `size` lies in the `i`-th set of a trick, laid from angle `angle`. */
function trickPose(i, j, size, angle, seed) {
  const yaw = (seed - 0.5) * 0.22;
  const gap = size > 3 ? 0.5 : 0.6;
  const along = (j - (size - 1) / 2) * gap;
  const x = TRICK[0] + Math.sin(angle) * 0.62 + Math.cos(yaw) * along;
  const z = TRICK[1] + Math.cos(angle) * 0.46 - Math.sin(yaw) * along;
  return { p: new THREE.Vector3(x, 0.012 + (i * 4 + j) * THICK, z), yaw };
}

/**
 * One card of the trick: it flies in from its player, then is swept to the discard pile. When it
 * completes the four cards of a rank (`four`: its place among them), they first line up together.
 */
function TrickCard({ kit, id, pose, from, settled, sweepAt, index, four }) {
  const ref = useRef();
  const start = useRef(settled ? -1e9 : performance.now() + index * 45);
  const { p, yaw } = pose;
  const turns = useMemo(() => ({ up: lying(yaw), from: lying(yaw + 0.5, from[2] > 3 ? 0 : 1), down: lying(yaw * 0.3 + (hash(id) - 0.5) * 0.3, 1), straight: lying(0) }), [yaw, from, id]);
  useFrame(() => {
    const now = performance.now();
    const g = ref.current;
    // Gathered: the four of them in a tight row above the table, every index in sight.
    const q = four != null && sweepAt ? ease(clamp01((now - sweepAt + FOUR.wait - FOUR.gather - four * 70) / 380)) : 0;
    const x = THREE.MathUtils.lerp(p.x, TRICK[0] + (four - 1.5) * 0.8, q);
    const y = THREE.MathUtils.lerp(p.y, 0.85 + four * 0.02, q);
    const z = THREE.MathUtils.lerp(p.z, TRICK[1], q);
    const s = sweepAt ? ease(clamp01((now - sweepAt - index * 12) / SWEEP.fly)) : 0;
    if (s > 0) {
      g.position.set(
        THREE.MathUtils.lerp(x, DISCARD[0], s),
        THREE.MathUtils.lerp(y, 0.3, s) + Math.sin(s * Math.PI) * 0.5,
        THREE.MathUtils.lerp(z, DISCARD[1], s),
      );
      g.quaternion.slerpQuaternions(q ? turns.straight : turns.up, turns.down, s);
      g.scale.setScalar(THREE.MathUtils.lerp(LAID, DISCARD_SCALE, s));
      return;
    }
    const t = ease(clamp01((now - start.current) / FLY_MS));
    g.position.set(
      THREE.MathUtils.lerp(from[0], x, t),
      THREE.MathUtils.lerp(from[1], y, t) + Math.sin(t * Math.PI) * 0.75,
      THREE.MathUtils.lerp(from[2], z, t),
    );
    g.quaternion.slerpQuaternions(turns.from, turns.up, t);
    if (q) g.quaternion.slerp(turns.straight, q);
    g.scale.setScalar(THREE.MathUtils.lerp(FAN_SCALE, LAID, t));
  });
  return <group ref={ref} position={from}><Card kit={kit} id={id} /></group>;
}

/** The cards I am about to lay, hovering where they would land. */
function Ghost({ kit, id, pose }) {
  const ref = useRef();
  const q = useMemo(() => lying(pose.yaw), [pose]);
  useFrame(() => {
    ref.current.position.copy(pose.p);
    ref.current.position.y += 0.36 + Math.sin(performance.now() / 320) * 0.04;
    ref.current.quaternion.copy(q);
  });
  return <group ref={ref} scale={LAID}><Card kit={kit} id={id} ghost /></group>;
}

/** A pile of face-down cards whose height follows `count`. */
function Pile({ kit, at, countRef, count, yaw = 0, scale = 1 }) {
  const box = useRef();
  const top = useRef();
  useFrame((_, dt) => {
    const n = countRef ? countRef() : count;
    const h = Math.max(0.0001, n * THICK * 1.6);
    const b = box.current;
    b.scale.y = THREE.MathUtils.lerp(b.scale.y, h, countRef ? 1 : damp(dt, 14));
    b.position.y = b.scale.y / 2 + 0.004;
    top.current.position.y = b.scale.y + 0.008;
    b.visible = top.current.visible = n > 0;
  });
  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, yaw, 0]} scale={[scale, 1, scale]}>
      <mesh ref={box} geometry={kit.stackGeo} material={kit.stackMat} scale={[0.96, 0.0001, 0.97]} castShadow receiveShadow />
      <group ref={top} rotation={[-Math.PI / 2, Math.PI, 0]}><mesh geometry={kit.geo.back} material={faceMaterial('back')} /></group>
    </group>
  );
}

/** A player's hand seen from behind: it spreads, shrinks, and lies down once they passed. */
function Fan({ kit, count, passed, dealStart, seat, seats, distance }) {
  const ref = useRef();
  const cards = useRef([]);
  useFrame((_, dt) => {
    const now = performance.now();
    const g = ref.current;
    const k = damp(dt, 8);
    g.rotation.x = THREE.MathUtils.lerp(g.rotation.x, passed ? 1.42 : 0.62, k);
    g.position.y = THREE.MathUtils.lerp(g.position.y, passed ? 0.05 : 0.36, k);
    const spread = Math.min(1.15, count * 0.1);
    for (let i = 0; i < count; i++) {
      const c = cards.current[i];
      if (!c) continue;
      const a = count > 1 ? (0.5 - i / (count - 1)) * spread : 0;
      const t = ease(clamp01((now - dealStart - (i * seats + seat) * (DEAL.step / seats) * 1.1) / DEAL.fly));
      c.visible = t > 0;
      const r = 1.5;
      const tx = -Math.sin(a) * r;
      const ty = Math.cos(a) * r - r;
      c.userData.x = THREE.MathUtils.lerp(c.userData.x ?? tx, tx, k);
      c.userData.y = THREE.MathUtils.lerp(c.userData.y ?? ty, ty, k);
      c.userData.a = THREE.MathUtils.lerp(c.userData.a ?? a, a, k);
      // Dealt from the middle of the table, flat, then raised into the hand.
      c.position.set(c.userData.x * t, c.userData.y * t, -i * 0.006 - (1 - t) * distance);
      c.rotation.set((1 - t) * -1.1, 0, c.userData.a * t);
    }
  });
  return (
    <group ref={ref} position={[0, 0.36, 0]} rotation={[0.62, 0, 0]} scale={FAN_SCALE}>
      {Array.from({ length: count }, (_, i) => (
        <group key={i} ref={(el) => { cards.current[i] = el; }} visible={false}><Card kit={kit} id={null} cast={i % 3 === 0} /></group>
      ))}
    </group>
  );
}

/** Cards dealt to me: they slide towards me, off the table (my hand is in the panel). */
function MyDeal({ kit, count, dealStart, seats }) {
  const cards = useRef([]);
  const q = useMemo(() => lying(0, 1), []);
  useFrame(() => {
    const now = performance.now();
    cards.current.forEach((c, i) => {
      if (!c) return;
      const t = clamp01((now - dealStart - i * DEAL.step * 1.1) / DEAL.fly);
      c.visible = t > 0 && t < 1;
      c.position.set(0, 0.3 + Math.sin(t * Math.PI) * 0.4, THREE.MathUtils.lerp(TRICK[1], MINE[2] + 0.4, t * t));
      c.quaternion.copy(q);
    });
  });
  return Array.from({ length: count }, (_, i) => (
    <group key={i} ref={(el) => { cards.current[i] = el; }} visible={false}><Card kit={kit} id={null} cast={false} /></group>
  ));
}

/** Cards exchanged between two players, face down, in a slow arc. */
function Gift({ kit, from, to, count, start }) {
  const ref = useRef();
  const q = useMemo(() => lying(Math.atan2(to[0] - from[0], to[2] - from[2]), 1), [from, to]);
  useFrame(() => {
    const t = clamp01((performance.now() - start) / 950);
    const e = t * t * (3 - 2 * t);
    ref.current.visible = t > 0 && t < 1;
    ref.current.position.set(
      THREE.MathUtils.lerp(from[0], to[0], e),
      THREE.MathUtils.lerp(from[1], to[1], e) + Math.sin(e * Math.PI) * 0.9,
      THREE.MathUtils.lerp(from[2], to[2], e),
    );
    ref.current.quaternion.copy(q);
  });
  return (
    <group ref={ref} visible={false}>
      {Array.from({ length: count }, (_, i) => (
        <group key={i} position={[(i - (count - 1) / 2) * 0.4, 0, -i * 0.01]} rotation={[0, 0, (i - (count - 1) / 2) * 0.2]} scale={0.8}><Card kit={kit} id={null} /></group>
      ))}
    </group>
  );
}

/** A pool of light on the velvet, under the player whose turn it is. */
function TurnGlow({ kit, at, scale = 2.5 }) {
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ map: kit.glow, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }), [kit]);
  const ref = useRef();
  useFrame((_, dt) => {
    const want = at ? 0.4 + Math.sin(performance.now() / 420) * 0.1 : 0;
    mat.opacity = THREE.MathUtils.lerp(mat.opacity, want, damp(dt, 7));
    if (at) {
      ref.current.position.x = THREE.MathUtils.lerp(ref.current.position.x, at[0], damp(dt, 10));
      ref.current.position.z = THREE.MathUtils.lerp(ref.current.position.z, at[1], damp(dt, 10));
    }
    ref.current.visible = mat.opacity > 0.01;
  });
  return <mesh ref={ref} geometry={kit.glowGeo} material={mat} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.008, 2]} scale={scale} />;
}

// ---------------------------------------------------------------------------------------
// The room
// ---------------------------------------------------------------------------------------

function ellipseRing(outer, inner, extrude) {
  const shape = new THREE.Shape();
  shape.absellipse(0, 0, TABLE.rx + outer, TABLE.rz + outer, 0, Math.PI * 2);
  const hole = new THREE.Path();
  hole.absellipse(0, 0, TABLE.rx + inner, TABLE.rz + inner, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  return extrude ? new THREE.ExtrudeGeometry(shape, extrude) : new THREE.ShapeGeometry(shape, 80);
}

function Table() {
  const velvet = useMemo(velvetTexture, []);
  const geo = useMemo(() => ({
    rail: ellipseRing(0.34, 0, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 4, curveSegments: 80 }),
    gilt: ellipseRing(0.05, -0.02, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2, curveSegments: 80 }),
    line: ellipseRing(0.25, 0.22),
  }), []);
  return (
    <group>
      <mesh position={[0, -0.05, 0]} scale={[TABLE.rx, 1, TABLE.rz]} receiveShadow>
        <cylinderGeometry args={[1, 1, 0.1, 80]} />
        <meshStandardMaterial attach="material-0" color="#101c40" />
        <meshStandardMaterial attach="material-1" map={velvet} roughness={0.95} />
        <meshStandardMaterial attach="material-2" color="#101c40" />
      </mesh>
      <mesh geometry={geo.rail} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.04, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#4a2412" roughness={0.28} metalness={0.1} />
      </mesh>
      <mesh geometry={geo.gilt} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]} receiveShadow>
        <meshStandardMaterial color="#d9ae52" metalness={0.95} roughness={0.28} />
      </mesh>
      <mesh geometry={geo.line} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.124, 0]}>
        <meshStandardMaterial color="#d9ae52" metalness={0.95} roughness={0.28} />
      </mesh>
      <mesh position={[0, -0.36, 0]} scale={[TABLE.rx + 0.2, 1, TABLE.rz + 0.2]} castShadow>
        <cylinderGeometry args={[1, 0.94, 0.55, 64, 1, true]} />
        <meshStandardMaterial color="#3a1b0d" roughness={0.4} />
      </mesh>
      <mesh position={[0, -1.3, 0]}>
        <cylinderGeometry args={[0.6, 1.1, 1.8, 24]} />
        <meshStandardMaterial color="#3a1b0d" roughness={0.4} />
      </mesh>
    </group>
  );
}

function Room() {
  const floor = useMemo(parquetTexture, []);
  const wall = useMemo(() => { const t = wallTexture(); t.repeat.set(5, 1); return t; }, []);
  return (
    <group>
      <mesh position={[0, -2.2, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[14, 64]} />
        <meshStandardMaterial map={floor} roughness={0.5} />
      </mesh>
      <mesh position={[0, -2.19, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[6.1, 72]} />
        <meshStandardMaterial color="#1b2c5e" roughness={1} />
      </mesh>
      {[[5.72, 5.85], [5.4, 5.48]].map(([a, b]) => (
        <mesh key={a} position={[0, -2.185, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <ringGeometry args={[a, b, 80]} />
          <meshStandardMaterial color="#c9a04a" roughness={0.8} />
        </mesh>
      ))}
      {/* The far side of a rotunda: the camera sits where the wall would close. */}
      <mesh position={[0, 1.3, 0]}>
        <cylinderGeometry args={[9.5, 9.5, 7, 72, 1, true, Math.PI - 1.95, 3.9]} />
        <meshStandardMaterial map={wall} side={THREE.BackSide} roughness={0.85} />
      </mesh>
    </group>
  );
}

/** The chandelier; it brightens for a new Président and lowers for the Trou (`mood`). */
function Lights({ decree }) {
  const spot = useRef();
  useFrame((_, dt) => {
    const t = decree ? performance.now() - decree.at : -1;
    const on = t > DECREE.stamp && t < DECREE.leave;
    const want = on && decree.role === 'president' ? 3.5 : on && decree.role === 'trou' ? 1.1 : 2.5;
    spot.current.intensity = THREE.MathUtils.lerp(spot.current.intensity, want, damp(dt, on ? 9 : 3));
  });
  const target = useMemo(() => new THREE.Object3D(), []);
  return (
    <>
      <ambientLight intensity={0.5} color="#ffe9cc" />
      <hemisphereLight args={['#fff0d6', '#1a2244', 0.5]} />
      <primitive object={target} position={[0, 0, -0.4]} />
      <spotLight
        ref={spot}
        position={[1.5, 10, 2.5]}
        target={target}
        angle={0.72}
        penumbra={0.7}
        intensity={2.5}
        decay={0}
        color="#ffe6b8"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0005}
        shadow-radius={5}
      />
    </>
  );
}

/** Reflections for the gilding, from a neutral studio. */
function Reflections() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.32;
    return () => { scene.environment = null; env.dispose(); pmrem.dispose(); };
  }, [gl, scene]);
  return null;
}

/** Frames the table: its whole width on narrow screens, its depth and the far seats on wide ones. */
function Framing() {
  const { camera, size } = useThree();
  const goal = useRef(null);
  const at = useMemo(() => new THREE.Vector3(0, 0, 0), []);
  useEffect(() => {
    const aspect = size.width / size.height;
    const vHalf = THREE.MathUtils.degToRad(camera.fov / 2);
    const hHalf = Math.atan(Math.tan(vHalf) * aspect);
    const dist = Math.max(3.5 / Math.tan(hHalf), 3.55 / Math.tan(vHalf));
    at.set(0, 0.25, -0.35);
    const next = at.clone().addScaledVector(new THREE.Vector3(0, 0.766, 0.643).normalize(), dist);
    if (!goal.current) { camera.position.copy(next); camera.lookAt(at); }
    goal.current = next;
  }, [camera, size, at]);
  useFrame((_, dt) => {
    if (!goal.current || camera.position.distanceToSquared(goal.current) < 1e-5) return;
    camera.position.lerp(goal.current, damp(dt, 5));
    camera.lookAt(at);
  });
  return null;
}

/** Moves each seat label (`.pi-anchor[data-seat=id]`, plain DOM) onto the rail before its seat. */
function Projector({ order }) {
  const { camera, size, gl } = useThree();
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    const box = gl.domElement.closest('.pi-stage');
    if (!box) return;
    for (const el of box.querySelectorAll('.pi-anchor[data-seat]')) {
      const k = order.indexOf(el.dataset.seat);
      if (k < 0) { el.style.opacity = '0'; continue; }
      const [x, z] = onTable(seatAngle(k, order.length), 1.06);
      v.set(x, 0.12, z).project(camera);
      const half = el.offsetWidth / 2 + 4;
      const left = Math.min(Math.max(((v.x + 1) / 2) * size.width, half), size.width - half);
      el.style.transform = `translate(${left}px, ${((1 - v.y) / 2) * size.height}px) translate(-50%, -50%)`;
      el.style.opacity = '1';
    }
  });
  return null;
}

// ---------------------------------------------------------------------------------------

function Play({ order, players, trick, trickNumber, round, dealStart, dealing, sweepAt, discarded, ghost, gifts, turn, meSeated, roleDelay, four, decree }) {
  const kit = useKit();
  const chairs = useChairKit();
  const n = order.length;
  const angle = (id) => seatAngle(Math.max(0, order.indexOf(id)), n);
  const handOf = (id) => {
    if (id === order[0] && meSeated) return MINE;
    const [x, z] = onTable(angle(id), FAN_AT);
    return [x, 0.5, z];
  };
  // Cards already on the table when the screen opens do not fly in again.
  const first = useRef(`${round}-${trickNumber}-${trick.length}`);
  const [r0, t0, c0] = first.current.split('-').map(Number);
  const settled = (i) => r0 === round && t0 === trickNumber && i < c0;
  const glowAt = turn && !(turn === order[0] && meSeated) ? onTable(angle(turn), FAN_AT) : null;
  return (
    <>
      <TurnGlow kit={kit} at={glowAt} />
      <TurnGlow kit={kit} at={four ? TRICK : null} scale={6.5} />
      {decree && <Decree key={round} role={decree.role} round={round} at={decree.at} />}
      {order.map((id, k) => {
        if (k === 0 && meSeated) return null;
        const a = seatAngle(k, n);
        const p = players[id];
        const [fx, fz] = onTable(a, FAN_AT);
        const [cx, cz] = onTable(a, 1.12);
        return (
          <group key={id}>
            <group position={[fx, 0, fz]} rotation={[0, a, 0]}>
              <Fan key={round} kit={kit} count={p.count} passed={p.passed} dealStart={dealStart} seat={k} seats={n} distance={Math.hypot(fx, fz) / FAN_SCALE} />
            </group>
            <group position={[cx + Math.sin(a) * 0.55, 0, cz + Math.cos(a) * 0.55]} rotation={[0, a, 0]}>
              <Chair kit={chairs} role={p.role} delay={roleDelay(id)} />
            </group>
          </group>
        );
      })}
      {meSeated && dealing && <MyDeal key={round} kit={kit} count={players[order[0]].count} dealStart={dealStart} seats={n} />}
      <Pile
        kit={kit}
        at={TRICK}
        yaw={0.08}
        countRef={() => (dealing ? Math.max(0, 52 - Math.floor(((performance.now() - dealStart) / (DEAL.step * 1.1)) * n)) : 0)}
      />
      <Pile kit={kit} at={DISCARD} count={discarded} yaw={-0.12} scale={DISCARD_SCALE} />
      {trick.map((t, i) => t.cards.map((c, j) => (
        <TrickCard
          key={`${round}-${trickNumber}-${c}`}
          kit={kit}
          id={c}
          index={j}
          pose={trickPose(i, j, t.cards.length, angle(t.playerId), hash(`${c}${round}`))}
          from={handOf(t.playerId)}
          settled={settled(i)}
          sweepAt={sweepAt}
          four={four?.includes(c) ? four.indexOf(c) : null}
        />
      )))}
      {ghost?.map((c, j) => <Ghost key={c} kit={kit} id={c} pose={trickPose(trick.length, j, ghost.length, 0, hash(`${rankOf(c)}`))} />)}
      {gifts.map((g) => <Gift key={g.id} kit={kit} from={handOf(g.from)} to={handOf(g.to)} count={g.count} start={g.start} />)}
    </>
  );
}

/**
 * @param {{ order: string[], players: Record<string, { count: number, passed: boolean, role: string|null }>,
 *   trick: { playerId: string, cards: string[] }[], trickNumber: number, round: number,
 *   dealing: boolean, dealStart: number, sweepAt: number|null, discarded: number,
 *   ghost: string[]|null, gifts: { id: number, from: string, to: string, count: number, start: number }[],
 *   turn: string|null, meSeated: boolean, roleDelay: (id: string) => number,
 *   four: string[]|null, decree: { role: string, at: number }|null }} props
 * `order[0]` sits in front of the camera. Labels are plain DOM in the same `.pi-stage` box.
 */
export default function Scene(props) {
  return (
    <Canvas
      className="pi-canvas"
      shadows
      dpr={[1, 2]}
      camera={{ fov: 36, near: 0.1, far: 60, position: [0, 8, 8] }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
    >
      <color attach="background" args={['#0d1430']} />
      <fog attach="fog" args={['#0d1430', 18, 34]} />
      <Reflections />
      <Lights decree={props.decree} />
      <Framing />
      <Room />
      <Table />
      <Play {...props} />
      <Projector order={props.order} />
    </Canvas>
  );
}
