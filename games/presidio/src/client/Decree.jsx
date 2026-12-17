// My title, at the end of a round: a decree rises from the table and unrolls before me, the seal
// comes down on it, then it is laid on the velvet while the others' seats drop in. Gold rains on
// a Président; the Trou's torn sheet loses a nail and swings.

import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { decreeTexture, glowTexture, sealTexture } from './art.js';
import { DECREE, TITLES } from './titles.js';

const W = 2.5;
const H = 3.1;
const REST = { p: new THREE.Vector3(-1.72, 0.03, 1.5), scale: 0.37 };
const ORIGIN = new THREE.Vector3(0, 0.1, 0.35);
const SEAL_AT = [0, -H * 0.3];

const clamp01 = (t) => Math.min(1, Math.max(0, t));
const smooth = (t) => t * t * (3 - 2 * t);
const out = (t) => 1 - (1 - t) ** 3;
const span = (t, a, b) => clamp01((t - a) / (b - a));
const FLAT = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0.22));

/** @param {{ role: string, round: number, at: number }} props  `at`: when the round ended (ms) */
export default function Decree({ role, round, at }) {
  const { camera, size } = useThree();
  const title = TITLES[role];
  const sheet = useRef();
  const swing = useRef();
  const paper = useRef();
  const rolls = useRef([]);
  const seal = useRef();
  const flash = useRef();
  const kit = useMemo(() => ({
    paper: new THREE.MeshStandardMaterial({ map: decreeTexture(role, round), roughness: 0.9, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, emissive: '#fff3d8', emissiveIntensity: 0.1 }),
    roll: new THREE.MeshStandardMaterial({ color: role === 'trou' ? '#b59a6c' : '#e2cfa2', roughness: 0.8 }),
    wax: new THREE.MeshStandardMaterial({ map: sealTexture(role), transparent: true, alphaTest: 0.4, roughness: 0.35, metalness: role === 'president' || role === 'vice' ? 0.45 : 0.05 }),
    flash: new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }),
  }), [role, round]);

  useFrame(() => {
    const t = performance.now() - at;
    const g = sheet.current;
    // Before me: as large as the view allows, facing the camera.
    const v = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const h = v * (size.width / size.height);
    const far = Math.max(W / (1.5 * h), H / (1.62 * v));
    const front = new THREE.Vector3(0, 0, -far).applyQuaternion(camera.quaternion).add(camera.position);
    const rise = out(span(t, 0, 520));
    const leave = smooth(span(t, DECREE.leave, DECREE.rest));
    g.visible = t > 0;
    g.position.lerpVectors(ORIGIN, front, rise).lerp(REST.p, leave);
    g.quaternion.slerpQuaternions(FLAT, camera.quaternion, rise).slerp(FLAT, leave);
    // The blow of the seal shakes the sheet.
    const hit = t - DECREE.stamp;
    const shake = hit > 0 && hit < 420 ? Math.exp(-hit / 110) * Math.sin(hit / 16) * 0.05 : 0;
    g.scale.setScalar(THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.3, 1, rise), REST.scale, leave) * (1 + shake));

    const open = Math.max(0.02, out(span(t, DECREE.open, DECREE.open + 560)));
    // Unrolled from the middle: the text is uncovered, not stretched.
    paper.current.scale.y = open;
    kit.paper.map.repeat.y = open;
    kit.paper.map.offset.y = (1 - open) / 2;
    rolls.current.forEach((r, i) => {
      r.position.y = (i ? -1 : 1) * (H / 2) * open;
      r.rotation.x = (i ? -1 : 1) * open * 7;
      // The Trou's sheet is torn at the bottom: nothing is left to hold a roll there.
      const thin = THREE.MathUtils.lerp(0.13, i && role === 'trou' ? 0.001 : 0.055, open);
      r.scale.set(1, thin, thin);
      r.visible = thin > 0.004;
    });

    if (role === 'trou') {
      // One nail gives way: the sheet swings from its other corner.
      const s = Math.max(0, hit - 420) / 1000;
      swing.current.rotation.z = -0.2 * (1 - Math.exp(-2.6 * s) * Math.cos(8.5 * s)) * (1 - leave);
    }

    const fall = span(t, DECREE.stamp - 190, DECREE.stamp);
    seal.current.visible = fall > 0;
    seal.current.position.z = 0.03 + (1 - fall * fall) * far * 0.45;
    seal.current.rotation.z = (role === 'trou' ? 0.5 : role === 'viceTrou' ? -0.28 : 0) + (1 - fall) * 0.9;
    kit.flash.opacity = hit > 0 && role !== 'trou' ? Math.exp(-hit / 260) * (role === 'president' ? 1 : 0.55) : 0;
    flash.current.scale.setScalar(1.4 + Math.max(0, hit) / 190);
    flash.current.visible = kit.flash.opacity > 0.01;
  });

  return (
    <group ref={sheet} visible={false}>
      <group ref={swing} position={[-W * 0.46, H * 0.47, 0]}>
        <group position={[W * 0.46, -H * 0.47, 0]}>
          <mesh ref={paper} material={kit.paper} castShadow><planeGeometry args={[W, H]} /></mesh>
          {[0, 1].map((i) => (
            <group key={i} ref={(el) => { rolls.current[i] = el; }}>
              <mesh material={kit.roll} rotation={[0, 0, Math.PI / 2]} castShadow><cylinderGeometry args={[1, 1, W * 1.03, 18]} /></mesh>
            </group>
          ))}
          <group position={[SEAL_AT[0], SEAL_AT[1], 0]}>
            <mesh ref={flash} material={kit.flash} position={[0, 0, 0.02]}><planeGeometry args={[1, 1]} /></mesh>
            <mesh ref={seal} material={kit.wax} visible={false} castShadow><planeGeometry args={[0.92, 0.92]} /></mesh>
          </group>
        </group>
      </group>
      {title.confetti > 0 && <Confetti count={title.confetti} silver={role === 'vice'} at={at + DECREE.stamp} />}
    </group>
  );
}

/** Scraps of gilt paper thrown up from the seal; they tumble down before the sheet. */
function Confetti({ count, silver, at }) {
  const ref = useRef();
  const bits = useMemo(() => Array.from({ length: count }, () => {
    const a = Math.random() * Math.PI * 2;
    const speed = 1.6 + Math.random() * 3.4;
    return {
      vx: Math.cos(a) * speed * 0.8, vy: 2.2 + Math.abs(Math.sin(a)) * speed, z: 0.1 + Math.random() * 0.9,
      spin: 4 + Math.random() * 9, turn: Math.random() * 6, size: 0.05 + Math.random() * 0.07,
    };
  }), [count]);
  const color = useMemo(() => (silver ? ['#e8ebf2', '#a9b1c6', '#7d1c2b'] : ['#ffe9a8', '#d8a93e', '#f6c752', '#2746a0']).map((c) => new THREE.Color(c)), [silver]);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const painted = useRef(false);
  useFrame(() => {
    const m = ref.current;
    if (!painted.current) {
      bits.forEach((_, i) => m.setColorAt(i, color[i % color.length]));
      m.instanceColor.needsUpdate = true;
      painted.current = true;
    }
    const t = (performance.now() - at) / 1000;
    m.visible = t > 0 && t < 2.6;
    if (!m.visible) return;
    bits.forEach((b, i) => {
      // Thrown, slowed by the air, then falling at a steady pace.
      const drag = (1 - Math.exp(-1.7 * t)) / 1.7;
      dummy.position.set(b.vx * drag + Math.sin(t * 3 + b.turn) * 0.12, SEAL_AT[1] + b.vy * 1.5 * drag - 0.95 * t * t, b.z);
      dummy.rotation.set(t * b.spin, t * b.spin * 0.6 + b.turn, b.turn);
      dummy.scale.setScalar(b.size * clamp01((2.6 - t) * 2));
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]} frustumCulled={false} visible={false}>
      <planeGeometry args={[1, 1.7]} />
      <meshStandardMaterial side={THREE.DoubleSide} metalness={0.5} roughness={0.35} />
    </instancedMesh>
  );
}
