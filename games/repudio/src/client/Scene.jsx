// RepudIO 3D table: a 1925 gambling den. Felt oval table with a wooden rail, a hanging lamp,
// leather cups with brass bands, ivory dice with red pips (aces ringed in gold).
// Everything is scripted (no physics): poses are targets the objects glide to, frame by frame.
//
// Seat frame: each seat is a group on an ellipse, rotated so its local +z points away from
// the table centre. The cup's opening is at its local origin, its closed end up (+y).

import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ROLL, counts, revealPlan } from './reveal.js';

const TABLE = { rx: 3.0, rz: 3.3 };
const SEATS = { rx: 2.25, rz: 2.5 };
const DIE = 0.28;
const CUP = 1.15; // cup scale
const COLORS = { felt: '#1d5a42', feltDeep: '#0f3526', brass: '#c9a24f', leather: '#5b2617', ivory: '#f3ead6', pip: '#8c1c24', wood: '#3a1f10', bg: '#0c0806' };
const PIPS = { 1: [4], 2: [2, 6], 3: [2, 4, 6], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
// Box material order: +x, -x, +y, -y, +z, -z. Opposite faces add up to 7.
const FACE_OF_SIDE = [2, 5, 1, 6, 3, 4];
// The rotation that brings a face on top.
const TOP = { 1: [0, 0, 0], 6: [Math.PI, 0, 0], 2: [0, 0, Math.PI / 2], 5: [0, 0, -Math.PI / 2], 3: [-Math.PI / 2, 0, 0], 4: [Math.PI / 2, 0, 0] };
// Dice under a cup: the centre and four around.
const CLUSTER = [[0, 0], [-0.27, -0.27], [0.27, -0.27], [0.27, 0.27], [-0.27, 0.27]];
const Y = new THREE.Vector3(0, 1, 0);

const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return ((h >>> 0) % 1000) / 1000; };
const damp = (dt, k = 9) => 1 - Math.exp(-k * dt);

/** Where seat `k` of `n` sits (me = 0, in front of the camera), and its rotation. */
export function seatPose(k, n) {
  let theta = 0;
  if (k > 0) {
    const others = n - 1;
    // The next player sits to my left (-x), then around the far side.
    theta = others === 1 ? Math.PI : (3 * Math.PI) / 2 - 0.12 - ((k - 1) * (Math.PI - 0.24)) / (others - 1);
  }
  return { position: [SEATS.rx * Math.sin(theta), 0, SEATS.rz * Math.cos(theta)], rotation: theta };
}

// ---------------------------------------------------------------------------------------
// Textures and shared materials
// ---------------------------------------------------------------------------------------

function canvasTexture(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function faceTexture(face) {
  return canvasTexture(256, (g, s) => {
    const grad = g.createRadialGradient(s / 2, s / 2, s * 0.1, s / 2, s / 2, s * 0.75);
    grad.addColorStop(0, '#fbf4e2');
    grad.addColorStop(1, '#e6d9bb');
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
    if (face === 1) {
      // The joker: an Art Deco star in brass, a red heart.
      const c = s / 2;
      g.save();
      g.translate(c, c);
      g.beginPath();
      for (let k = 0; k < 16; k++) {
        const r = k % 2 ? s * 0.13 : k % 4 ? s * 0.3 : s * 0.4;
        const a = (k / 16) * Math.PI * 2 - Math.PI / 2;
        g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      g.closePath();
      const sg = g.createLinearGradient(-s * 0.4, -s * 0.4, s * 0.4, s * 0.4);
      sg.addColorStop(0, '#f2d58a');
      sg.addColorStop(0.5, '#c9a24f');
      sg.addColorStop(1, '#8a6a2a');
      g.fillStyle = sg;
      g.fill();
      g.lineWidth = s * 0.012;
      g.strokeStyle = '#6e5220';
      g.stroke();
      g.beginPath(); g.arc(0, 0, s * 0.075, 0, Math.PI * 2);
      g.fillStyle = '#8c1c24';
      g.fill();
      g.restore();
      return;
    }
    for (const i of PIPS[face]) {
      const x = s * (0.24 + 0.26 * (i % 3));
      const y = s * (0.24 + 0.26 * Math.floor(i / 3));
      const r = s * 0.085;
      const pg = g.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
      pg.addColorStop(0, '#b2303a');
      pg.addColorStop(1, '#5e0f16');
      g.fillStyle = pg;
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
  });
}

function feltTexture() {
  return canvasTexture(1024, (g, s) => {
    const c = s / 2;
    const grad = g.createRadialGradient(c, c, s * 0.05, c, c, s * 0.5);
    grad.addColorStop(0, '#23704f');
    grad.addColorStop(0.7, COLORS.felt);
    grad.addColorStop(1, COLORS.feltDeep);
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
    // Felt grain.
    const img = g.getImageData(0, 0, s, s);
    let seed = 7;
    for (let i = 0; i < img.data.length; i += 4) {
      seed = (seed * 16807) % 2147483647;
      const n = ((seed % 21) - 10) * 0.9;
      img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n;
    }
    g.putImageData(img, 0, 0);
    // Art Deco inlay: double gold line near the edge, a sunburst in the middle.
    g.strokeStyle = 'rgba(214,176,92,.75)';
    g.lineWidth = 5;
    for (const r of [0.455, 0.44]) { g.beginPath(); g.arc(c, c, s * r, 0, Math.PI * 2); g.stroke(); }
    g.lineWidth = 3;
    g.strokeStyle = 'rgba(214,176,92,.28)';
    for (let k = 0; k < 36; k++) {
      const a = (k / 36) * Math.PI * 2;
      g.beginPath();
      g.moveTo(c + Math.cos(a) * s * 0.07, c + Math.sin(a) * s * 0.07);
      g.lineTo(c + Math.cos(a) * s * (k % 2 ? 0.14 : 0.18), c + Math.sin(a) * s * (k % 2 ? 0.14 : 0.18));
      g.stroke();
    }
    g.strokeStyle = 'rgba(214,176,92,.4)';
    g.beginPath(); g.arc(c, c, s * 0.06, 0, Math.PI * 2); g.stroke();
    for (let k = 0; k < 4; k++) {
      // Fans on the four sides of the inlay.
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
      const x = c + Math.cos(a) * s * 0.4;
      const y = c + Math.sin(a) * s * 0.4;
      for (let j = -2; j <= 2; j++) {
        const b = a + Math.PI + j * 0.22;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(b) * s * 0.05, y + Math.sin(b) * s * 0.05); g.stroke();
      }
    }
  });
}

function glowTexture() {
  return canvasTexture(128, (g, s) => {
    const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    grad.addColorStop(0, 'rgba(255,214,120,1)');
    grad.addColorStop(0.45, 'rgba(255,190,80,.55)');
    grad.addColorStop(1, 'rgba(255,170,60,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
  });
}

function useKit() {
  return useMemo(() => {
    const brass = new THREE.MeshStandardMaterial({ color: COLORS.brass, metalness: 1, roughness: 0.32 });
    return {
      dieGeo: new RoundedBoxGeometry(DIE, DIE, DIE, 3, DIE * 0.16),
      dieMats: FACE_OF_SIDE.map((f) => new THREE.MeshStandardMaterial({ map: faceTexture(f), roughness: 0.42, metalness: 0 })),
      cupGeo: new THREE.LatheGeometry([
        [0.53, 0], [0.5, 0.06], [0.47, 0.42], [0.44, 0.8], [0.4, 0.87], [0.25, 0.89], [0, 0.89],
      ].map(([x, y]) => new THREE.Vector2(x, y)), 40),
      cupMat: new THREE.MeshStandardMaterial({ color: COLORS.leather, roughness: 0.78, metalness: 0.05, side: THREE.DoubleSide }),
      bandGeo: [new THREE.TorusGeometry(0.505, 0.022, 8, 48), new THREE.TorusGeometry(0.432, 0.02, 8, 48)],
      brass,
      glowGeo: new THREE.PlaneGeometry(DIE * 2.6, DIE * 2.6),
      glowMap: glowTexture(),
    };
  }, []);
}

// ---------------------------------------------------------------------------------------
// Pieces
// ---------------------------------------------------------------------------------------

function topQuat(face, yaw) {
  return new THREE.Quaternion().setFromAxisAngle(Y, yaw).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...TOP[face])));
}

/**
 * One die resting at `at` (seat frame), showing `face`. `lit` (ms timestamp) raises it and
 * lights the felt under it; `leave` (ms) sends it away; `arrive` (ms) brings it in.
 */
function Die({ kit, face, at, yaw, lit, glow, leave, arrive, onClick }) {
  const ref = useRef();
  const glowRef = useRef();
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ map: kit.glowMap, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }), [kit]);
  const q = useMemo(() => topQuat(face, yaw), [face, yaw]);
  useFrame((_, dt) => {
    const now = performance.now();
    const d = ref.current;
    let y = DIE / 2;
    let scale = 1;
    let spin = 0;
    if (lit != null && now >= lit) {
      const t = (now - lit) / 1000;
      y += 0.07 + Math.max(0, Math.sin(Math.min(t * 7, Math.PI)) * 0.16);
    }
    if (arrive != null) {
      const t = Math.min(1, Math.max(0, (now - arrive) / 450));
      scale = t < 1 ? 1 - (1 - t) ** 3 : 1;
      y += (1 - scale) * 0.9;
      spin = (1 - scale) * 4;
    }
    if (leave != null && now >= leave) {
      const t = Math.min(1, (now - leave) / 700);
      y += t * t * 1.8;
      scale = Math.max(0.001, 1 - t);
      spin = t * 5;
    }
    // Dice slide on the felt (spread out when my cup is lifted, gathered under it otherwise).
    d.position.set(
      THREE.MathUtils.lerp(d.position.x, at[0], damp(dt, 9)),
      THREE.MathUtils.lerp(d.position.y || y, y, damp(dt, 14)),
      THREE.MathUtils.lerp(d.position.z, at[1], damp(dt, 9)),
    );
    glowRef.current.position.set(d.position.x, 0.004, d.position.z);
    d.scale.setScalar(scale);
    if (spin) d.quaternion.copy(q).multiply(new THREE.Quaternion().setFromAxisAngle(Y, spin));
    else d.quaternion.copy(q);
    const want = (lit != null && now >= lit ? 0.95 : glow ? 0.45 : 0) * (leave != null && now >= leave ? 0 : 1);
    mat.opacity = THREE.MathUtils.lerp(mat.opacity, want, damp(dt, 10));
    glowRef.current.visible = mat.opacity > 0.01;
  });
  return (
    <>
      <mesh ref={ref} geometry={kit.dieGeo} material={kit.dieMats} castShadow position={[at[0], DIE / 2, at[1]]} onClick={onClick} />
      <mesh ref={glowRef} geometry={kit.glowGeo} material={mat} rotation={[-Math.PI / 2, 0, 0]} position={[at[0], 0.004, at[1]]} />
    </>
  );
}

// Cup poses in the seat frame.
const POSE = {
  down: { p: [0, 0, 0], r: [0, 0, 0] },
  // Lifted above the dice and tipped back, as a hand shows what was under it.
  up: { p: [0, 1.3, 0.35], r: [0.45, 0, 0] },
  // Mine lies on my right, opening towards my dice, so it never hides them.
  // Tipped 0.1 rad more so that it rests on both brass bands (the cup is tapered), its lowest
  // point (band radius × CUP = 0.61) just above the felt.
  mine: { p: [1.22, 0.615, -0.05], r: [0, 0, -Math.PI / 2 - 0.1024] },
};
const quatOf = (r) => new THREE.Quaternion().setFromEuler(new THREE.Euler(...r));
const POSE_Q = Object.fromEntries(Object.entries(POSE).map(([k, v]) => [k, quatOf(v.r)]));

/** A cup gliding to its pose; shaken while the dice are rolled. */
function Cup({ kit, pose, rollStart, seed, onToggle, invite }) {
  const ref = useRef();
  const hover = useRef(false);
  const glowMat = useMemo(() => new THREE.MeshStandardMaterial({ color: COLORS.leather, roughness: 0.6, metalness: 0.05, side: THREE.DoubleSide, emissive: '#7a4a12', emissiveIntensity: 0 }), []);
  useEffect(() => {
    // First frame: straight to the pose.
    ref.current.position.set(...POSE[pose].p);
    ref.current.quaternion.copy(POSE_Q[pose]);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useFrame((_, dt) => {
    const now = performance.now();
    const g = ref.current;
    const target = new THREE.Vector3(...POSE[pose].p);
    const tq = POSE_Q[pose].clone();
    let k = 7;
    const t = rollStart != null ? now - rollStart : Infinity;
    if (t < ROLL.slam) {
      // Lifted, then shaken in small circles, then slammed down.
      target.set(0, 0.32, 0);
      tq.copy(POSE_Q.down);
      if (t > ROLL.lift && t < ROLL.shakeEnd) {
        const w = now / 1000;
        target.x += Math.sin(w * 31 + seed * 9) * 0.07;
        target.z += Math.cos(w * 27 + seed * 5) * 0.07;
        target.y += Math.abs(Math.sin(w * 22 + seed)) * 0.12;
        tq.multiply(quatOf([Math.sin(w * 29 + seed) * 0.16, 0, Math.cos(w * 25) * 0.16]));
        k = 30;
      }
    } else if (t < ROLL.peek) {
      target.set(0, 0, 0);
      tq.copy(POSE_Q.down);
      k = 40;
    } else if (onToggle) {
      // Mine may be lifted: it rises a little under the pointer, and breathes until I first look.
      if (hover.current) target.y += 0.1;
      else if (invite && pose === 'down') target.y += Math.max(0, Math.sin(now / 260)) * 0.05;
    }
    if (onToggle) glowMat.emissiveIntensity = THREE.MathUtils.lerp(glowMat.emissiveIntensity, hover.current ? 0.55 : 0, damp(dt, 12));
    g.position.lerp(target, damp(dt, k));
    g.quaternion.slerp(tq, damp(dt, k * 0.8));
  });
  return (
    <group
      ref={ref}
      scale={CUP}
      onClick={onToggle ? (e) => { e.stopPropagation(); onToggle(); } : undefined}
      onPointerOver={onToggle ? (e) => { e.stopPropagation(); hover.current = true; document.body.style.cursor = 'pointer'; } : undefined}
      onPointerOut={onToggle ? () => { hover.current = false; document.body.style.cursor = ''; } : undefined}
    >
      <mesh geometry={kit.cupGeo} material={onToggle ? glowMat : kit.cupMat} castShadow receiveShadow />
      <mesh geometry={kit.bandGeo[0]} material={kit.brass} position={[0, 0.07, 0]} rotation={[Math.PI / 2, 0, 0]} />
      <mesh geometry={kit.bandGeo[1]} material={kit.brass} position={[0, 0.8, 0]} rotation={[Math.PI / 2, 0, 0]} />
    </group>
  );
}

/** A seat: its cup, its dice when they may be seen, and its label. */
function Seat({ kit, k, n, id, isMe, mode, rollStart, dice, out, plan, verdictAt, result, focus, round, peek, onPeek, invite }) {
  const { position, rotation } = seatPose(k, n);
  const rolling = mode === 'rolling';
  const open = mode === 'reveal' || (isMe && peek && !rolling);
  let pose = 'down';
  if (mode === 'reveal') pose = isMe ? 'mine' : 'up';
  else if (open) pose = 'mine';
  // My dice stay on the table under my cup between peeks; nobody else's are known before the reveal.
  const shown = mode === 'reveal' ? dice : isMe && !rolling ? dice : null;
  const row = (_, i, a) => [(i - (a.length - 1) / 2) * 0.4, -0.05 + Math.abs(i - (a.length - 1) / 2) * 0.05];
  const slots = isMe && open ? (shown ?? []).map(row) : CLUSTER;
  const toggle = isMe && mode === 'bid' && onPeek ? onPeek : null;
  const lostIndex = mode === 'reveal' && result?.loserId === id ? (shown?.length ?? 0) - 1 : -1;
  const gain = mode === 'reveal' && result?.winnerId === id && (shown?.length ?? 5) < 5;
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      {!out && <Cup kit={kit} pose={pose} rollStart={mode === 'rolling' ? rollStart : null} seed={k + 1} onToggle={toggle} invite={invite} />}
      {shown?.map((face, i) => {
        const at = slots[i] ?? [0, 0];
        const l = plan.find((x) => x.id === id && x.index === i);
        return (
          <Die
            key={`${round}-${i}`}
            kit={kit}
            face={face}
            at={at}
            yaw={(hash(`${id}-${round}-${i}`) - 0.5) * 0.8}
            lit={l ? l.at : null}
            glow={mode === 'bid' && isMe && open && focus && counts(face, focus.face, focus.wild)}
            leave={i === lostIndex ? verdictAt : null}
            onClick={toggle && open ? (e) => { e.stopPropagation(); toggle(); } : undefined}
          />
        );
      })}
      {gain && <Die key={`${round}-gain`} kit={kit} face={6} at={isMe ? [(shown.length - (shown.length - 1) / 2) * 0.4, 0] : CLUSTER[shown.length]} yaw={0.2} arrive={verdictAt} />}
    </group>
  );
}

// ---------------------------------------------------------------------------------------
// The room
// ---------------------------------------------------------------------------------------

function Table() {
  const felt = useMemo(() => feltTexture(), []);
  const rail = useMemo(() => {
    const shape = new THREE.Shape();
    shape.absellipse(0, 0, TABLE.rx + 0.38, TABLE.rz + 0.38, 0, Math.PI * 2);
    const hole = new THREE.Path();
    hole.absellipse(0, 0, TABLE.rx, TABLE.rz, 0, Math.PI * 2, true);
    shape.holes.push(hole);
    return new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 4, curveSegments: 72 });
  }, []);
  const inlay = useMemo(() => {
    const shape = new THREE.Shape();
    shape.absellipse(0, 0, TABLE.rx + 0.2, TABLE.rz + 0.2, 0, Math.PI * 2);
    const hole = new THREE.Path();
    hole.absellipse(0, 0, TABLE.rx + 0.17, TABLE.rz + 0.17, 0, Math.PI * 2, true);
    shape.holes.push(hole);
    return new THREE.ShapeGeometry(shape, 72);
  }, []);
  return (
    <group>
      <mesh position={[0, -0.05, 0]} scale={[TABLE.rx, 1, TABLE.rz]} receiveShadow>
        <cylinderGeometry args={[1, 1, 0.1, 72]} />
        <meshStandardMaterial attach="material-0" color={COLORS.feltDeep} roughness={1} />
        <meshStandardMaterial attach="material-1" map={felt} roughness={0.95} />
        <meshStandardMaterial attach="material-2" color={COLORS.feltDeep} roughness={1} />
      </mesh>
      <mesh geometry={rail} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.04, 0]} castShadow receiveShadow>
        <meshStandardMaterial color={COLORS.wood} roughness={0.38} metalness={0.1} />
      </mesh>
      <mesh geometry={inlay} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.145, 0]}>
        <meshStandardMaterial color={COLORS.brass} metalness={1} roughness={0.3} />
      </mesh>
      <mesh position={[0, -0.6, 0]} scale={[TABLE.rx + 0.2, 1, TABLE.rz + 0.2]}>
        <cylinderGeometry args={[1, 0.85, 1, 48, 1, true]} />
        <meshStandardMaterial color="#24130a" roughness={0.6} />
      </mesh>
      <mesh position={[0, -2.2, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[60, 48]} />
        <meshStandardMaterial color="#1a0f08" roughness={0.9} />
      </mesh>
    </group>
  );
}

function Lamp() {
  const target = useMemo(() => { const o = new THREE.Object3D(); o.position.set(0, 0, 0.4); return o; }, []);
  return (
    <group position={[0, 7.5, 0]}>
      <mesh position={[0, 2.5, 0]}>
        <cylinderGeometry args={[0.015, 0.015, 5, 6]} />
        <meshStandardMaterial color="#111" />
      </mesh>
      <mesh position={[0, 0.25, 0]}>
        <coneGeometry args={[0.95, 0.55, 40, 1, true]} />
        <meshStandardMaterial color="#1f5a43" roughness={0.25} metalness={0.3} side={THREE.DoubleSide} emissive="#0c2a1e" />
      </mesh>
      <mesh position={[0, -0.02, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.95, 0.025, 8, 48]} />
        <meshStandardMaterial color={COLORS.brass} metalness={1} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.08, 0]}>
        <sphereGeometry args={[0.14, 16, 12]} />
        <meshBasicMaterial color="#fff2c8" />
      </mesh>
      <primitive object={target} position={[0, -7.5, 0.4]} />
      <spotLight
        position={[0, 0, 0]}
        target={target}
        angle={0.6}
        penumbra={0.5}
        intensity={3.1}
        decay={0}
        color="#ffe2a8"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0004}
      />
    </group>
  );
}

/**
 * Frames the table: its whole width on narrow screens, its whole depth on wide ones. When the
 * box changes (the panel grows or shrinks), the camera glides to its new place.
 */
function Framing() {
  const { camera, size } = useThree();
  const goal = useRef(null);
  const at = useMemo(() => new THREE.Vector3(0, 0, 0.35), []);
  useEffect(() => {
    const aspect = size.width / size.height;
    const vHalf = THREE.MathUtils.degToRad(camera.fov / 2);
    const hHalf = Math.atan(Math.tan(vHalf) * aspect);
    const dist = Math.max(3.35 / Math.tan(hHalf), 4.1 / Math.tan(vHalf));
    const dir = new THREE.Vector3(0, 0.76, 0.65).normalize();
    const next = at.clone().addScaledVector(dir, dist);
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

/**
 * @param {{ order: string[], players: Record<string, { diceCount: number, out: boolean }>,
 *   myDice: number[], mode: 'rolling'|'bid'|'reveal', rollStart: number, revealStart: number,
 *   result: object|null, focus: { face: number, wild: boolean }|null, round: number }} props
 * Seat labels are plain DOM (`.rp-anchor[data-seat]`, in the same box as the canvas): the
 * scene moves them over their cups every frame.
 */
export default function Scene({ order, players, myDice, mode, rollStart, revealStart, result, focus, round, peek, onPeek, invite }) {
  return (
    <Canvas
      className="rp-canvas"
      shadows
      dpr={[1, 2]}
      camera={{ fov: 38, near: 0.1, far: 60, position: [0, 8, 7] }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
    >
      <color attach="background" args={[COLORS.bg]} />
      <fog attach="fog" args={[COLORS.bg, 12, 26]} />
      <ambientLight intensity={0.32} color="#ffdcb0" />
      <hemisphereLight args={['#ffe6c0', '#100804', 0.25]} />
      <Framing />
      <Lamp />
      <Table />
      <Kit order={order} players={players} myDice={myDice} mode={mode} rollStart={rollStart} revealStart={revealStart} result={result} focus={focus} round={round} peek={peek} onPeek={onPeek} invite={invite} />
      <Projector order={order} players={players} mode={mode} />
    </Canvas>
  );
}

function Kit({ order, players, myDice, mode, rollStart, revealStart, result, focus, round, peek, onPeek, invite }) {
  const kit = useKit();
  const plan = useMemo(() => {
    if (mode !== 'reveal' || !result) return { lit: [], verdictAt: 0 };
    const p = revealPlan(result, order);
    return { lit: p.lit.map((x) => ({ ...x, at: revealStart + x.at })), verdictAt: revealStart + p.verdictAt };
  }, [mode, result, order, revealStart]);
  return order.map((id, k) => (
    <Seat
      key={id}
      kit={kit}
      k={k}
      n={order.length}
      id={id}
      isMe={k === 0 && myDice != null}
      mode={mode}
      rollStart={rollStart}
      dice={mode === 'reveal' ? result?.dice[id] ?? [] : k === 0 ? myDice : null}
      out={!!players[id]?.out && !(mode === 'reveal' && result?.dice[id]?.length)}
      plan={plan.lit}
      verdictAt={plan.verdictAt}
      result={result}
      focus={focus}
      round={round}
      peek={peek}
      onPeek={onPeek}
      invite={invite}
    />
  ));
}

/** Moves each seat label (`.rp-anchor[data-seat=id]`) over its cup. */
function Projector({ order, players, mode }) {
  const { camera, size, gl } = useThree();
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    const box = gl.domElement.closest('.rp-stage');
    if (!box) return;
    for (const el of box.querySelectorAll('.rp-anchor[data-seat]')) {
      const k = order.indexOf(el.dataset.seat);
      if (k < 0) { el.style.opacity = '0'; continue; }
      const { position: [x, , z], rotation } = seatPose(k, order.length);
      const out = players[el.dataset.seat]?.out;
      const y = out ? 0.3 : mode === 'reveal' ? 2.2 : 1.15;
      v.set(x + 0.15 * Math.sin(rotation), y, z + 0.15 * Math.cos(rotation)).project(camera);
      // Never above the top of the table's box: a far label slides down onto its cup instead.
      // and never past the sides (room kept for the marks that stick out of a label).
      // The shout sticks out above the card: it counts too.
      const shout = el.querySelector('.rp-bubble--shout');
      const above = shout ? shout.offsetHeight + 4 : 0;
      const top = Math.max(((1 - v.y) / 2) * size.height, el.offsetHeight + above + 6);
      const half = el.offsetWidth / 2 + 14;
      const left = Math.min(Math.max(((v.x + 1) / 2) * size.width, half), size.width - half);
      el.style.transform = `translate(${left}px, ${top}px) translate(-50%, -100%)`;
      el.style.opacity = v.z < 1 ? '1' : '0';
    }
  });
  return null;
}
