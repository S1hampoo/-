import { useMemo } from 'react';
import { Float, RoundedBox } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { useUiStore } from '../store';
import { season, SEASONS } from '../seasons';

// 밥 돔 — 겉면 위에 나머지 재료를 얹기 위해 반지름·중심을 상수로 잡는다
const DOME_R = 0.62;
const DOME_Y = 0.02;
/** 중심에서 수평거리 r만큼 떨어진 곳의 돔 겉면 높이 */
function onDome(r: number): number {
  return DOME_Y + Math.sqrt(Math.max(0, DOME_R * DOME_R - r * r));
}

// 결과 화면의 요리 한 그릇. 1위 계절이 그릇과 밥을, 2위 계절이 고명을 칠한다 —
// "봄 향기를 머금은 여름 덮밥"이라는 이름이 그림에서도 같은 두 색으로 읽히게.
// 쌓는 순서가 그대로 조리의 단계(밥 → 고기 → 야채 → 소스)다.
export function DishScene() {
  const rank = useUiStore((s) => s.rank);
  const team = useUiStore((s) => s.team);
  const height = useThree((s) => s.viewport.height);

  const order = rank?.order ?? SEASONS.map((s) => s.id);
  const first = season(order[0]);
  const second = season(order[1] ?? order[0]);
  const mine = season(team);

  // 고명은 결정적으로 흩어야 한다 — 리렌더마다 위치가 바뀌면 결과 화면이 들썩인다.
  // y는 밥 돔의 겉면에서 구한다: 돔 안쪽에 두면 통째로 묻혀 "쌓였다"가 안 읽힌다.
  const garnish = useMemo(() => {
    const n = 9;
    return Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2 + (rank?.round ?? 0) * 0.3;
      const r = 0.2 + (i % 3) * 0.17;
      return {
        x: Math.cos(a) * r,
        z: Math.sin(a) * r,
        y: onDome(r) + 0.05,
        k: i % 3,
      };
    });
  }, [rank?.round]);

  // 고기 세 점도 같은 겉면 위에
  const meat = useMemo(
    () => [-0.3, 0.04, 0.32].map((x, i) => ({ x, z: (i - 1) * 0.18, y: onDome(Math.hypot(x, (i - 1) * 0.18)) + 0.06 })),
    [],
  );

  const y = height * 0.16;

  return (
    <Float speed={1.3} rotationIntensity={0.12} floatIntensity={0.35}>
      <group position={[0, y, 0]} rotation={[0.34, 0, 0]}>
        {/* 그릇 — 크롬 키치 */}
        <mesh position={[0, -0.14, 0]}>
          <cylinderGeometry args={[0.92, 0.62, 0.44, 40, 1, true]} />
          <meshPhysicalMaterial color={first.color} metalness={0.9} roughness={0.12} envMapIntensity={1.4} side={2} />
        </mesh>
        <mesh position={[0, -0.36, 0]}>
          <cylinderGeometry args={[0.62, 0.34, 0.14, 32]} />
          <meshPhysicalMaterial color="#ffffff" metalness={1} roughness={0.06} envMapIntensity={1.5} />
        </mesh>

        {/* 밥 */}
        <mesh position={[0, DOME_Y, 0]}>
          <sphereGeometry args={[DOME_R, 32, 20, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshPhysicalMaterial color="#FFFDF2" roughness={0.5} clearcoat={0.6} clearcoatRoughness={0.4} envMapIntensity={0.7} />
        </mesh>

        {/* 고기 */}
        {meat.map((m, i) => (
          <RoundedBox key={i} args={[0.3, 0.13, 0.22]} radius={0.05} smoothness={3} position={[m.x, m.y, m.z]} rotation-y={i * 0.7}>
            <meshPhysicalMaterial color={second.color} roughness={0.3} clearcoat={1} clearcoatRoughness={0.2} envMapIntensity={0.9} />
          </RoundedBox>
        ))}

        {/* 야채 + 소스 */}
        {garnish.map((g, i) => (
          <mesh key={i} position={[g.x, g.y, g.z]} rotation={[i * 0.6, i * 0.4, 0]}>
            {g.k === 0 ? (
              <torusGeometry args={[0.11, 0.05, 10, 20]} />
            ) : g.k === 1 ? (
              <sphereGeometry args={[0.09, 20, 20]} />
            ) : (
              <capsuleGeometry args={[0.045, 0.12, 6, 12]} />
            )}
            <meshPhysicalMaterial
              color={g.k === 2 ? mine.color : first.toys[(i + 1) % first.toys.length]}
              roughness={g.k === 1 ? 0.06 : 0.25}
              clearcoat={1}
              clearcoatRoughness={0.1}
              envMapIntensity={1.2}
            />
          </mesh>
        ))}
      </group>
    </Float>
  );
}
