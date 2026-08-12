import { useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useUiStore } from '../store';
import { OPENING_GRAD, season } from '../seasons';

const BG_Z = -3;

// 선택한 계절이 배경이 된다. 4스톱 그라데이션을 캔버스에서 굽고 평면에 붙인다 —
// 공모 요강 "밝고 선명·저명도 지양"이 명시 조건이라 어느 계절도 어두운 쪽으로 가지 않는다.
export function SeasonBg() {
  const team = useUiStore((s) => s.team);
  const width = useThree((s) => s.viewport.width);
  const height = useThree((s) => s.viewport.height);
  const camZ = useThree((s) => s.camera.position.z);

  const texture = useMemo(() => {
    // 고르기 전에는 계절이 없다 — season(null)의 봄 폴백을 여기서 쓰면 배경이 봄 키컬러가 된다
    const stops = team ? season(team).grad : OPENING_GRAD;
    const c = document.createElement('canvas');
    c.width = 2;
    c.height = 512;
    const ctx = c.getContext('2d')!;
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    stops.forEach((color, i) => g.addColorStop(i / (stops.length - 1), color));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 2, 512);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, [team]);

  // the plane sits behind z=0, so scale the z=0 viewport up to cover the frustum there
  const k = ((camZ - BG_Z) / camZ) * 1.05;

  return (
    <mesh position={[0, 0, BG_Z]} scale={[width * k, height * k, 1]}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial map={texture} toneMapped={false} />
    </mesh>
  );
}
