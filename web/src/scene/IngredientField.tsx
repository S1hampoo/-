import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import type { Group, Sprite } from 'three';
import { useUiStore } from '../store';
import { OPENING_TOY_TINTS, season } from '../seasons';

// 준혁 「볼」 시트를 12타일로 자른 것 중 내 계절 색 세 형태 (2026-08-11).
// 이전에는 구·둥근상자·토러스·캡슐을 절차적으로 그려 조리 단계(밥·고기·야채·소스)를
// 표현했는데, 그 단계 표시가 08-11 회의로 빠졌고 입체 요소도 엔진 실사용 에셋으로
// 바뀌었다 — 광장 화면과 폰이 같은 물건을 띄우는 게 이 교체의 값이다.
const SHAPES = ['sphere', 'star', 'coil'] as const;

interface Toy {
  shape: number;
  x: number;
  y: number;
  z: number;
  s: number;
  speed: number;
  phase: number;
  spin: number;
}

export function IngredientField() {
  const width = useThree((s) => s.viewport.width);
  const height = useThree((s) => s.viewport.height);
  const team = useUiStore((s) => s.team);
  const group = useRef<Group>(null!);

  // 고르기 전에는 계절이 없다 — 흰 에셋에 포스터 팔레트를 곱해 띄운다 (해민 2026-08-12).
  // season(null)의 봄 폴백을 쓰면 오프닝 화면이 봄 키컬러로 칠해진다.
  const asset = team ? season(team).asset : 'white';
  // 자기 계절 세 장만 받는다 (장당 ~100KB). 열두 장을 다 받으면 광장 셀룰러에서 낭비다.
  const maps = useTexture(SHAPES.map((sh) => `/balls/${asset}_${sh}.png`));

  const toys = useMemo<Toy[]>(
    () =>
      Array.from({ length: 16 }, (_, i) => ({
        shape: i % SHAPES.length,
        x: (Math.random() - 0.5) * (width - 1.2),
        y: (Math.random() * 0.55 - 0.38) * height,
        z: -0.6 - Math.random() * 1.2,
        // 스프라이트는 평면 전체가 1유닛이라 예전 절차적 지오메트리(반지름 0.15)와 같은
        // 수를 주면 화면을 덮는다. 실측으로 0.55~1.25는 CSS 60~125px였고, 그 크기면
        // 장식이 아니라 주인공이 된다.
        s: 0.28 + Math.random() * 0.34,
        speed: 0.5 + Math.random(),
        phase: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.8,
      })),
    [width, height, asset],
  );

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    group.current.children.forEach((child, i) => {
      const toy = toys[i];
      if (!toy) return;
      child.position.y = toy.y + Math.sin(t * toy.speed + toy.phase) * 0.22;
      // 스프라이트는 카메라를 향해 고정이라 x·y 회전이 안 먹는다. 머티리얼의 2D 회전을 돌린다
      // (머티리얼은 스프라이트마다 따로 만들어져야 한다 — 공유하면 열세 개가 한 몸으로 돈다).
      const mat = (child as Sprite).material;
      if (mat) mat.rotation += toy.spin * delta;
    });
  });

  return (
    <group ref={group}>
      {toys.map((toy, i) => (
        <sprite key={`${asset}-${i}`} position={[toy.x, toy.y, toy.z]} scale={[toy.s, toy.s, 1]}>
          <spriteMaterial
            map={maps[toy.shape]}
            color={team ? '#ffffff' : OPENING_TOY_TINTS[i % OPENING_TOY_TINTS.length]}
            transparent
            depthWrite={false}
          />
        </sprite>
      ))}
    </group>
  );
}
