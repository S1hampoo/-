import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { rippleBus } from '../net/socket';

const MAX = 80;

interface Ripple {
  px: number;
  py: number;
  vx: number;
  vy: number;
  life: number;
  ttl: number;
  size: number;
}

// other players' taps drift in from the top edge — the crowd made visible on my phone
export function EdgeRipples() {
  const mesh = useRef<THREE.InstancedMesh>(null!);
  const viewport = useThree((s) => s.viewport);

  const parts = useMemo<Ripple[]>(
    () => Array.from({ length: MAX }, () => ({ px: 0, py: 0, vx: 0, vy: 0, life: 1, ttl: 1, size: 0 })),
    [],
  );
  const cursor = useRef(0);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const colorObj = useMemo(() => new THREE.Color(), []);

  useEffect(() => {
    rippleBus.fire = (x, color) => {
      const wx = (x / 10) * (viewport.width / 2) * 0.9;
      const wy = viewport.height / 2 - 0.3;
      for (let i = 0; i < 5; i++) {
        const idx = cursor.current;
        cursor.current = (cursor.current + 1) % MAX;
        const p = parts[idx];
        p.px = wx + (Math.random() - 0.5) * 0.5;
        p.py = wy + (Math.random() - 0.5) * 0.3;
        p.vx = (Math.random() - 0.5) * 0.5;
        p.vy = -0.6 - Math.random() * 0.8;
        p.life = 0;
        p.ttl = 0.8 + Math.random() * 0.5;
        p.size = 0.035 + Math.random() * 0.045;
        if (mesh.current) {
          mesh.current.setColorAt(idx, colorObj.set(color));
          if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true;
        }
      }
    };
    return () => {
      rippleBus.fire = null;
    };
  }, [viewport.width, viewport.height, parts, colorObj]);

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
        p.px += p.vx * delta;
        p.py += p.vy * delta;
        const k = Math.max(0, 1 - p.life / p.ttl);
        dummy.position.set(p.px, p.py, 0.3);
        dummy.rotation.set(p.life * 4, p.life * 3, 0);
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
      <meshPhysicalMaterial metalness={1} roughness={0.1} envMapIntensity={1.2} />
    </instancedMesh>
  );
}
