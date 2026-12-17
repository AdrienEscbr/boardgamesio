// The seats of the palace: each title has its own, from the Président's throne to the Trou's
// wobbly stool. A chair faces the table along its local -z; the top of the table is y = 0.

import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

const FLOOR = -2.2;
const SEAT = -0.95;

/** A chair back: straight sides and a rounded (or pointed) top, extruded along z. */
function archGeometry(width, height, depth, { crest = 0, inset = 0 } = {}) {
  const w = width / 2 - inset;
  const h = height - inset;
  const s = new THREE.Shape();
  const shoulder = h - w * 0.55;
  s.moveTo(-w, inset);
  s.lineTo(-w, shoulder);
  s.bezierCurveTo(-w, h - w * 0.05, -w * 0.45, h, -w * 0.22, h + crest * 0.5);
  s.quadraticCurveTo(0, h + crest, w * 0.22, h + crest * 0.5);
  s.bezierCurveTo(w * 0.45, h, w, h - w * 0.05, w, shoulder);
  s.lineTo(w, inset);
  s.closePath();
  const bevel = Math.min(0.035, depth * 0.35);
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 18 });
}

export function useChairKit() {
  return useMemo(() => {
    const std = (p) => new THREE.MeshStandardMaterial(p);
    return {
      gold: std({ color: '#d9ae52', metalness: 0.95, roughness: 0.28 }),
      silver: std({ color: '#b9bcc4', metalness: 0.9, roughness: 0.32 }),
      blue: std({ color: '#2746a0', roughness: 0.85 }),
      burgundy: std({ color: '#7d1c2b', roughness: 0.85 }),
      cream: std({ color: '#d9cdb0', roughness: 0.55 }),
      sage: std({ color: '#6d7f9c', roughness: 0.9 }),
      wood: std({ color: '#6b4426', roughness: 0.7 }),
      oldWood: std({ color: '#7d5f3f', roughness: 0.95 }),
      throneFrame: archGeometry(1.5, 2.75, 0.16, { crest: 0.28 }),
      thronePad: archGeometry(1.5, 2.75, 0.1, { crest: 0.2, inset: 0.15 }),
      viceFrame: archGeometry(1.3, 2.15, 0.13, { crest: 0.1 }),
      vicePad: archGeometry(1.3, 2.15, 0.09, { crest: 0.06, inset: 0.13 }),
      star: starGeometry(),
      box: new THREE.BoxGeometry(1, 1, 1),
      ball: new THREE.SphereGeometry(1, 18, 14),
      rod: new THREE.CylinderGeometry(1, 0.8, 1, 12),
      disc: new THREE.CylinderGeometry(1, 1, 1, 36),
      ring: new THREE.TorusGeometry(1, 0.11, 10, 44),
    };
  }, []);
}

function starGeometry() {
  const s = new THREE.Shape();
  for (let k = 0; k < 10; k++) {
    const r = k % 2 ? 0.09 : 0.21;
    const a = (k / 10) * Math.PI * 2 + Math.PI / 2;
    if (k) s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  return new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.015, bevelSegments: 2 });
}

const Part = ({ geo, mat, at = [0, 0, 0], size = [1, 1, 1], turn }) => (
  <mesh geometry={geo} material={mat} position={at} scale={size} rotation={turn} castShadow receiveShadow />
);

const Legs = ({ kit, mat, w, d, r = 0.06, top = SEAT }) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => (
  <Part key={`${x}${z}`} geo={kit.rod} mat={mat} at={[x * w, (FLOOR + top) / 2, z * d]} size={[r, top - FLOOR, r]} />
));

// The back panels face the table: their pad sits on the -z side of the frame.
const BACK_Z = 0.5;

function Throne({ kit }) {
  return (
    <>
      <Part geo={kit.throneFrame} mat={kit.gold} at={[0, SEAT, BACK_Z]} />
      <Part geo={kit.thronePad} mat={kit.blue} at={[0, SEAT, BACK_Z - 0.1]} />
      <Part geo={kit.star} mat={kit.gold} at={[0, SEAT + 2.1, BACK_Z - 0.2]} size={[1.25, 1.25, 1]} />
      {/* The sash of the office, across the back. */}
      <Part geo={kit.box} mat={kit.burgundy} at={[0, SEAT + 1.15, BACK_Z - 0.145]} size={[0.2, 1.75, 0.03]} turn={[0, 0, 0.62]} />
      <Part geo={kit.ball} mat={kit.gold} at={[0, SEAT + 3.12, BACK_Z + 0.08]} size={[0.11, 0.11, 0.11]} />
      {[-1, 1].map((s) => (
        <group key={s}>
          <Part geo={kit.ball} mat={kit.gold} at={[s * 0.74, SEAT + 2.5, BACK_Z + 0.08]} size={[0.1, 0.13, 0.1]} />
          <Part geo={kit.box} mat={kit.gold} at={[s * 0.72, SEAT + 0.62, 0.02]} size={[0.13, 0.1, 0.95]} />
          <Part geo={kit.ball} mat={kit.gold} at={[s * 0.72, SEAT + 0.64, -0.48]} size={[0.12, 0.12, 0.12]} />
          <Part geo={kit.rod} mat={kit.gold} at={[s * 0.72, SEAT + 0.3, -0.42]} size={[0.05, 0.6, 0.05]} />
        </group>
      ))}
      <Part geo={kit.box} mat={kit.blue} at={[0, SEAT + 0.08, 0]} size={[1.3, 0.2, 1]} />
      <Part geo={kit.box} mat={kit.gold} at={[0, SEAT - 0.07, 0]} size={[1.42, 0.12, 1.1]} />
      <Legs kit={kit} mat={kit.gold} w={0.6} d={0.44} r={0.075} />
    </>
  );
}

function Armchair({ kit }) {
  return (
    <>
      <Part geo={kit.viceFrame} mat={kit.silver} at={[0, SEAT, BACK_Z]} />
      <Part geo={kit.vicePad} mat={kit.burgundy} at={[0, SEAT, BACK_Z - 0.08]} />
      <Part geo={kit.ball} mat={kit.silver} at={[0, SEAT + 2.3, BACK_Z + 0.06]} size={[0.09, 0.09, 0.09]} />
      {[-1, 1].map((s) => <Part key={s} geo={kit.box} mat={kit.silver} at={[s * 0.62, SEAT + 0.55, 0.05]} size={[0.1, 0.08, 0.85]} />)}
      <Part geo={kit.box} mat={kit.burgundy} at={[0, SEAT + 0.05, 0]} size={[1.15, 0.17, 0.95]} />
      <Part geo={kit.box} mat={kit.silver} at={[0, SEAT - 0.08, 0]} size={[1.24, 0.1, 1.02]} />
      <Legs kit={kit} mat={kit.silver} w={0.52} d={0.42} />
    </>
  );
}

/** A medallion chair: an oval back on two posts. */
function Medallion({ kit }) {
  return (
    <>
      <Part geo={kit.disc} mat={kit.sage} at={[0, SEAT + 1.18, BACK_Z]} size={[0.5, 0.08, 0.58]} turn={[Math.PI / 2, 0, 0]} />
      <Part geo={kit.ring} mat={kit.cream} at={[0, SEAT + 1.18, BACK_Z]} size={[0.52, 0.6, 0.6]} />
      {[-1, 1].map((s) => <Part key={s} geo={kit.rod} mat={kit.cream} at={[s * 0.34, SEAT + 0.35, BACK_Z]} size={[0.055, 0.8, 0.055]} />)}
      <Part geo={kit.box} mat={kit.sage} at={[0, SEAT + 0.03, 0]} size={[1, 0.15, 0.9]} />
      <Part geo={kit.box} mat={kit.cream} at={[0, SEAT - 0.08, 0]} size={[1.08, 0.1, 0.98]} />
      <Legs kit={kit} mat={kit.cream} w={0.46} d={0.4} r={0.055} />
    </>
  );
}

/** A kitchen chair: two posts and three slats. */
function Kitchen({ kit }) {
  return (
    <>
      {[-1, 1].map((s) => <Part key={s} geo={kit.rod} mat={kit.wood} at={[s * 0.42, SEAT + 0.72, BACK_Z]} size={[0.05, 1.5, 0.05]} />)}
      {[0.5, 0.9, 1.3].map((y) => <Part key={y} geo={kit.box} mat={kit.wood} at={[0, SEAT + y, BACK_Z]} size={[0.86, 0.17, 0.05]} />)}
      <Part geo={kit.box} mat={kit.wood} at={[0, SEAT, 0.05]} size={[0.98, 0.08, 0.95]} />
      <Legs kit={kit} mat={kit.wood} w={0.42} d={0.4} r={0.045} />
    </>
  );
}

/** Three legs, one too short: it leans, and rocks now and then. */
function Stool({ kit }) {
  const ref = useRef();
  useFrame(() => {
    const t = performance.now() / 1000;
    const rock = Math.max(0, Math.sin(t * 0.7)) ** 6;
    ref.current.rotation.z = 0.07 - rock * 0.1 * (0.5 + 0.5 * Math.cos(t * 9));
  });
  return (
    <group ref={ref} position={[0, FLOOR, 0.1]}>
      <Part geo={kit.disc} mat={kit.oldWood} at={[0, 2, 0]} size={[0.52, 0.12, 0.52]} />
      {[0.4, 2.5, 4.6].map((a) => (
        <Part key={a} geo={kit.rod} mat={kit.oldWood} at={[Math.cos(a) * 0.36, 1, Math.sin(a) * 0.36]} size={[0.055, 2, 0.055]} turn={[-Math.sin(a) * 0.13, 0, Math.cos(a) * 0.13]} />
      ))}
      <Part geo={kit.ring} mat={kit.oldWood} at={[0, 0.8, 0]} size={[0.42, 0.42, 0.3]} turn={[Math.PI / 2, 0, 0]} />
    </group>
  );
}

const SEATS = { president: Throne, vice: Armchair, neutre: Medallion, viceTrou: Kitchen, trou: Stool };

/** The seat of a title. When the title changes, the new seat drops in after `delay` ms. */
export default function Chair({ kit, role, delay = 0 }) {
  const ref = useRef();
  const [shown, setShown] = useState(role ?? 'neutre');
  const born = useRef(-1e9);
  const want = role ?? 'neutre';
  useEffect(() => {
    if (want === shown) return undefined;
    const t = setTimeout(() => { born.current = performance.now(); setShown(want); }, delay);
    return () => clearTimeout(t);
  }, [want]); // eslint-disable-line react-hooks/exhaustive-deps
  useFrame(() => {
    const t = Math.min(1, (performance.now() - born.current) / 620);
    // A drop, then a small bounce.
    const y = t < 0.6 ? 2.6 * (1 - (t / 0.6) ** 2) : 0.16 * Math.sin(((t - 0.6) / 0.4) * Math.PI);
    ref.current.position.y = t >= 1 ? 0 : y;
    const s = t >= 1 ? 1 : Math.min(1, 0.5 + t);
    ref.current.scale.setScalar(s);
  });
  const Seat = SEATS[shown];
  return <group ref={ref}><Seat kit={kit} /></group>;
}
