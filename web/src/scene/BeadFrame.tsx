import { useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import { Instance, Instances, useTexture } from '@react-three/drei';
import { useUiStore } from '../store';
import { OPENING_TOY_TINTS, season } from '../seasons';

interface Bead {
  x: number;
  y: number;
  s: number;
  shape: number;
}

const SHAPES = ['sphere', 'star', 'coil'] as const;

// volumetric border — "테두리의 볼륨" guideline: the frame is sculptural, not a line.
// 구슬은 절차적 크롬 구체였는데 준혁 「볼」 에셋으로 교체했다 (해민 2026-08-11).
// 판은 XY평면에 놓이고 카메라가 -Z를 보므로 빌보딩 없이 그대로 정면이다. 형태마다
// Instances를 하나씩 써서 테두리 200여 개가 드로우콜 셋으로 끝난다 — 스프라이트를
// 하나씩 놓으면 개당 드로우콜이라 광장 폰에서 프레임이 깎인다.
export function BeadFrame() {
  const width = useThree((s) => s.viewport.width);
  const height = useThree((s) => s.viewport.height);
  const team = useUiStore((s) => s.team);
  // 고르기 전에는 계절이 없다 — 흰 에셋에 포스터 팔레트를 곱한다 (해민 2026-08-12).
  // season(null)의 봄 폴백이 오프닝 테두리 구슬을 봄 키컬러로 칠하고 있었다.
  const asset = team ? season(team).asset : 'white';
  const maps = useTexture(SHAPES.map((sh) => `/balls/${asset}_${sh}.png`));

  const beads = useMemo<Bead[]>(() => {
    const inset = 0.3;
    const w = width - inset * 2;
    const h = height - inset * 2;
    const per = 2 * (w + h);
    const n = Math.max(12, Math.round(per / 0.62));
    const out: Bead[] = [];
    for (let i = 0; i < n; i++) {
      const d = (i / n) * per;
      let x: number;
      let y: number;
      if (d < w) {
        x = -w / 2 + d;
        y = h / 2;
      } else if (d < w + h) {
        x = w / 2;
        y = h / 2 - (d - w);
      } else if (d < 2 * w + h) {
        x = w / 2 - (d - w - h);
        y = -h / 2;
      } else {
        x = -w / 2;
        y = -h / 2 + (d - 2 * w - h);
      }
      // 판은 1×1이라 예전 구(반지름 s, 지름 2s)와 같아 보이려면 두 배로 잡는다
      out.push({ x, y, s: (i % 2 === 0 ? 0.17 : 0.1) * 2, shape: i % SHAPES.length });
    }
    // bigger corner ornaments
    for (const [ci, [cx, cy]] of ([[-1, 1], [1, 1], [1, -1], [-1, -1]] as const).entries()) {
      out.push({ x: (cx * w) / 2, y: (cy * h) / 2, s: 0.27 * 2, shape: ci % SHAPES.length });
    }
    return out;
  }, [width, height]);

  return (
    <>
      {SHAPES.map((sh, si) => {
        const mine = beads.filter((b) => b.shape === si);
        return (
          <Instances key={`${asset}-${sh}`} limit={Math.max(1, mine.length)} frustumCulled={false}>
            <planeGeometry args={[1, 1]} />
            <meshBasicMaterial
              map={maps[si]}
              color={team ? '#ffffff' : OPENING_TOY_TINTS[si % OPENING_TOY_TINTS.length]}
              transparent
              depthWrite={false}
              toneMapped={false}
            />
            {mine.map((b, i) => (
              <Instance key={i} position={[b.x, b.y, 0]} scale={b.s} />
            ))}
          </Instances>
        );
      })}
    </>
  );
}
