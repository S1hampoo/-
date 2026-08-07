import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import type { Group } from 'three';
import { useUiStore } from '../store';
import { season } from '../seasons';

// 조리의 단계 = 재료의 종류. 인덱스가 store.stage와 같은 순서다 (밥·고기·야채·소스)
type Kind = 'rice' | 'meat' | 'veg' | 'sauce';
const KINDS: readonly Kind[] = ['rice', 'meat', 'veg', 'sauce'];

interface Toy {
  kind: Kind;
  x: number;
  y: number;
  z: number;
  s: number;
  color: string;
  speed: number;
  phase: number;
  spin: number;
}

// 유휴 재료 산포 — "플레이가 유도되는 디자인" 가이드라인. 지금 조리 중인 단계의 재료가
// 크게·많이 뜨므로, 화면만 봐도 지금 무엇을 쌓고 있는지 읽힌다 (피드백 1-1 "직관성 부족").
export function IngredientField() {
  const width = useThree((s) => s.viewport.width);
  const height = useThree((s) => s.viewport.height);
  const team = useUiStore((s) => s.team);
  const stage = useUiStore((s) => s.stage);
  const group = useRef<Group>(null!);

  const toys = useMemo<Toy[]>(() => {
    const palette = season(team).toys;
    const active = KINDS[Math.min(stage, KINDS.length - 1)];
    return Array.from({ length: 13 }, (_, i) => {
      // 3분의 2는 현재 단계 재료, 나머지는 이미 쌓인 재료들이 섞여 떠 있다
      const kind = i % 3 === 2 ? KINDS[i % KINDS.length] : active;
      const emphasis = kind === active ? 1.35 : 0.8;
      return {
        kind,
        x: (Math.random() - 0.5) * (width - 1.2),
        y: (Math.random() * 0.55 - 0.38) * height,
        z: -0.6 - Math.random() * 1.2,
        s: (0.5 + Math.random() * 0.6) * emphasis,
        color: palette[i % palette.length],
        speed: 0.5 + Math.random(),
        phase: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.8,
      };
    });
  }, [width, height, team, stage]);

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
            roughness={toy.kind === 'sauce' ? 0.08 : 0.28}
            clearcoat={1}
            clearcoatRoughness={0.15}
            envMapIntensity={toy.kind === 'sauce' ? 1.3 : 0.8}
          />
        );
        if (toy.kind === 'meat') {
          return (
            <RoundedBox key={i} args={[0.34, 0.2, 0.26]} radius={0.08} smoothness={3} position={[toy.x, toy.y, toy.z]} scale={toy.s}>
              {mat}
            </RoundedBox>
          );
        }
        if (toy.kind === 'veg') {
          return (
            <mesh key={i} position={[toy.x, toy.y, toy.z]} scale={toy.s}>
              <torusGeometry args={[0.16, 0.075, 12, 24]} />
              {mat}
            </mesh>
          );
        }
        if (toy.kind === 'rice') {
          return (
            <mesh key={i} position={[toy.x, toy.y, toy.z]} scale={toy.s} rotation-z={0.5}>
              <capsuleGeometry args={[0.07, 0.14, 6, 12]} />
              {mat}
            </mesh>
          );
        }
        return (
          <mesh key={i} position={[toy.x, toy.y, toy.z]} scale={toy.s}>
            <sphereGeometry args={[0.15, 24, 24]} />
            {mat}
          </mesh>
        );
      })}
    </group>
  );
}
