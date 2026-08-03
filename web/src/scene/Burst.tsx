import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { burstBus } from '../net/socket';
import { useUiStore } from '../store';

const MAX = 160;
const GRAVITY = 6;

interface Particle {
  px: number;
  py: number;
  pz: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  ttl: number;
  size: number;
  spin: number;
  rot: number;
}

// pooled chrome sparkle burst at the tap point
export function Burst() {
  const mesh = useRef<THREE.InstancedMesh>(null!);
  const size = useThree((s) => s.size);
  const viewport = useThree((s) => s.viewport);

  const parts = useMemo<Particle[]>(
    () =>
      Array.from({ length: MAX }, () => ({
        px: 0, py: 0, pz: 0, vx: 0, vy: 0, vz: 0,
        life: 1, ttl: 1, size: 0, spin: 0, rot: 0,
      })),
    [],
  );
  const cursor = useRef(0);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const colorObj = useMemo(() => new THREE.Color(), []);

  useEffect(() => {
    burstBus.fire = (clientX, clientY, force) => {
      // player's assigned color leads the confetti palette
      const colors = [useUiStore.getState().accent, '#ffe83a', '#ffffff', '#7ae7ff'];
      const wx = (clientX / size.width - 0.5) * viewport.width;
      const wy = -(clientY / size.height - 0.5) * viewport.height;
      const n = 10 + Math.round(force * 16);
      for (let i = 0; i < n; i++) {
        const idx = cursor.current;
        cursor.current = (cursor.current + 1) % MAX;
        const p = parts[idx];
        const a = Math.random() * Math.PI * 2;
        const sp = (1.5 + Math.random() * 2.5) * (0.6 + force * 0.8);
        p.px = wx;
        p.py = wy;
        p.pz = 0.5;
        p.vx = Math.cos(a) * sp * 0.7;
        p.vy = Math.abs(Math.sin(a)) * sp;
        p.vz = (Math.random() - 0.5) * 1.2;
        p.life = 0;
        p.ttl = 0.55 + Math.random() * 0.4;
        p.size = 0.06 + Math.random() * 0.08 + force * 0.05;
        p.spin = (Math.random() - 0.5) * 12;
        p.rot = Math.random() * Math.PI;
        if (mesh.current) {
          mesh.current.setColorAt(idx, colorObj.set(colors[Math.floor(Math.random() * colors.length)]));
          if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true;
        }
      }
    };
    return () => {
      burstBus.fire = null;
    };
  }, [size.width, size.height, viewport.width, viewport.height, parts, colorObj]);

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const m = mesh.current;
    for (let i = 0; i < MAX; i++) {
      const p = parts[i];
      if (p.life >= p.ttl) {
        dummy.position.set(0, 0, -50);
        dummy.scale.setScalar(0.0001);
      } else {
        p.life += delta;
        p.vy -= GRAVITY * delta;
        p.px += p.vx * delta;
        p.py += p.vy * delta;
        p.pz += p.vz * delta;
        p.rot += p.spin * delta;
        const k = Math.max(0, 1 - p.life / p.ttl);
        dummy.position.set(p.px, p.py, p.pz);
        dummy.rotation.set(p.rot, p.rot * 0.7, 0);
        dummy.scale.setScalar(p.size * k);
      }
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, MAX]} frustumCulled={false}>
      <octahedronGeometry args={[1, 0]} />
      <meshPhysicalMaterial metalness={1} roughness={0.05} envMapIntensity={1.5} />
    </instancedMesh>
  );
}
