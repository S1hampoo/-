import { useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';

// Good Luck 發發發 poster gradient: hot pink → soft pink → white → yellow → green
const STOPS: ReadonlyArray<[number, string]> = [
  [0, '#ff2fb3'],
  [0.26, '#ff9fd8'],
  [0.5, '#ffffff'],
  [0.72, '#ffe83a'],
  [1, '#2fd05e'],
];

const BG_Z = -3;

export function GradientBg() {
  const width = useThree((s) => s.viewport.width);
  const height = useThree((s) => s.viewport.height);
  const camZ = useThree((s) => s.camera.position.z);

  const texture = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 2;
    c.height = 512;
    const ctx = c.getContext('2d')!;
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    for (const [at, color] of STOPS) g.addColorStop(at, color);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 2, 512);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);

  // the plane sits behind z=0, so scale the z=0 viewport up to cover the frustum there
  const k = ((camZ - BG_Z) / camZ) * 1.05;

  return (
    <mesh position={[0, 0, BG_Z]} scale={[width * k, height * k, 1]}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial map={texture} toneMapped={false} />
    </mesh>
  );
}
