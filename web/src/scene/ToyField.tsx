import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import type { Group } from 'three';
import { useUiStore } from '../store';

type ToyKind = 'donut' | 'ball' | 'dice' | 'cross';

interface Toy {
  kind: ToyKind;
  x: number;
  y: number;
  z: number;
  s: number;
  color: string;
  speed: number;
  phase: number;
  spin: number;
}

const TOY_COLORS = ['#ff3fd8', '#ffe83a', '#ffffff', '#7ae7ff', '#ff8a3d'];
const KINDS: readonly ToyKind[] = ['donut', 'ball', 'dice', 'cross'];

// idle toy scatter — "플레이가 유도되는 디자인" guideline: loose playful pieces
// (dice ref) drifting in the tap field, asking to be poked
export function ToyField() {
  const width = useThree((s) => s.viewport.width);
  const height = useThree((s) => s.viewport.height);
  const seedsCount = useUiStore((s) => s.seedsCount);
  const group = useRef<Group>(null!);

  // carried-over gallery-reaction seeds show up as extra plush crosses this generation
  const toys = useMemo<Toy[]>(() => {
    const base: Toy[] = Array.from({ length: 11 }, (_, i) => ({
      kind: KINDS[i % KINDS.length],
      x: (Math.random() - 0.5) * (width - 1.2),
      y: (Math.random() * 0.55 - 0.38) * height,
      z: -0.6 - Math.random() * 1.2,
      s: 0.55 + Math.random() * 0.7,
      color: TOY_COLORS[i % TOY_COLORS.length],
      speed: 0.5 + Math.random(),
      phase: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 0.8,
    }));
    for (let i = 0; i < Math.min(seedsCount, 6); i++) {
      base.push({
        kind: 'cross',
        x: (Math.random() - 0.5) * (width - 1.2),
        y: (Math.random() * 0.4 - 0.3) * height,
        z: -0.4 - Math.random(),
        s: 0.8 + Math.random() * 0.4,
        color: TOY_COLORS[i % TOY_COLORS.length],
        speed: 0.6 + Math.random(),
        phase: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 1.1,
      });
    }
    return base;
  }, [width, height, seedsCount]);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    group.current.children.forEach((child, i) => {
      const toy = toys[i];
      if (!toy) return;
      child.position.y = toy.y + Math.sin(t * toy.speed + toy.phase) * 0.22;
      child.rotation.x += toy.spin * delta;
      child.rotation.y += toy.spin * 0.8 * delta;
    });
  });

  return (
    <group ref={group}>
      {toys.map((toy, i) => {
        const mat = (
          <meshPhysicalMaterial
            color={toy.color}
            roughness={0.25}
            clearcoat={1}
            clearcoatRoughness={0.15}
            envMapIntensity={0.8}
          />
        );
        if (toy.kind === 'cross') {
          // plush plus-shape — nod to the UE spring character
          return (
            <group key={i} position={[toy.x, toy.y, toy.z]} scale={toy.s}>
              <mesh>
                <capsuleGeometry args={[0.07, 0.28, 6, 12]} />
                {mat}
              </mesh>
              <mesh rotation-z={Math.PI / 2}>
                <capsuleGeometry args={[0.07, 0.28, 6, 12]} />
                {mat}
              </mesh>
            </group>
          );
        }
        if (toy.kind === 'dice') {
          return (
            <RoundedBox key={i} args={[0.26, 0.26, 0.26]} radius={0.06} smoothness={3} position={[toy.x, toy.y, toy.z]} scale={toy.s}>
              {mat}
            </RoundedBox>
          );
        }
        return (
          <mesh key={i} position={[toy.x, toy.y, toy.z]} scale={toy.s}>
            {toy.kind === 'donut' ? <torusGeometry args={[0.16, 0.075, 12, 24]} /> : <sphereGeometry args={[0.16, 24, 24]} />}
            {mat}
          </mesh>
        );
      })}
    </group>
  );
}
