import { useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import { Instance, Instances } from '@react-three/drei';

interface Bead {
  x: number;
  y: number;
  s: number;
  color: string;
}

const CHROME_TINTS = ['#f6f6ff', '#ffd0f4', '#d9fff0'];

// volumetric border — "테두리의 볼륨" guideline: the frame is sculptural, not a line
export function BeadFrame() {
  const width = useThree((s) => s.viewport.width);
  const height = useThree((s) => s.viewport.height);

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
      out.push({
        x,
        y,
        s: i % 2 === 0 ? 0.17 : 0.1,
        color: CHROME_TINTS[i % CHROME_TINTS.length],
      });
    }
    // bigger corner ornaments
    for (const [cx, cy] of [[-1, 1], [1, 1], [1, -1], [-1, -1]] as const) {
      out.push({ x: (cx * w) / 2, y: (cy * h) / 2, s: 0.27, color: '#ffd0f4' });
    }
    return out;
  }, [width, height]);

  return (
    <Instances limit={220} frustumCulled={false}>
      <sphereGeometry args={[1, 24, 24]} />
      <meshPhysicalMaterial metalness={1} roughness={0.08} envMapIntensity={1.4} />
      {beads.map((b, i) => (
        <Instance key={i} position={[b.x, b.y, 0]} scale={b.s} color={b.color} />
      ))}
    </Instances>
  );
}
