import { Suspense } from 'react';
import { Environment, Lightformer } from '@react-three/drei';
import { BeadFrame } from './BeadFrame';
import { IngredientField } from './IngredientField';
import { Burst } from './Burst';
import { SeasonBg } from './SeasonBg';
import { EdgeRipples } from './EdgeRipples';
import { useUiStore } from '../store';

export function Scene() {
  const phase = useUiStore((s) => s.phase);
  const ended = useUiStore((s) => s.ended);
  return (
    <>
      <SeasonBg />

      {/* custom env map: white key + pink/cyan rims give the chrome its candy tint,
          no external HDR fetch (venue phones on cellular) */}
      <Environment resolution={256} frames={1}>
        {/* bright env floor color — without it the cubemap is black and all chrome reads near-black */}
        <color attach="background" args={['#e9f6ff']} />
        <Lightformer form="rect" intensity={3} color="#ffffff" position={[0, 5, -9]} scale={[10, 10, 1]} />
        <Lightformer form="rect" intensity={2.2} color="#ff9ff3" position={[-5, 1, -1]} rotation-y={Math.PI / 2} scale={[10, 3, 1]} />
        <Lightformer form="rect" intensity={2.2} color="#9ff3ff" position={[5, -1, -1]} rotation-y={-Math.PI / 2} scale={[10, 3, 1]} />
        <Lightformer form="rect" intensity={1.6} color="#ff3fd8" position={[0, -5, 2]} rotation-x={Math.PI / 2} scale={[10, 10, 1]} />
      </Environment>

      <Suspense fallback={null}>
        <BeadFrame />
      </Suspense>
      {phase === 'play' && !ended ? (
        <>
          {/* IngredientField가 볼 에셋 텍스처를 로드하며 suspend한다 — 경계가 없으면
              캔버스 전체가 한 프레임 통째로 사라진다 */}
          <Suspense fallback={null}>
            <IngredientField />
          </Suspense>
          <Burst />
          <EdgeRipples />
        </>
      ) : null}
      {/* 결과 페이즈의 절차적 그릇(<DishScene/>)은 뺐다 — 계절음식 사진이 그 자리를
          대신하고, 둘을 같이 두면 사진 위로 흰 돔이 떠 있게 된다 (2026-08-11) */}
    </>
  );
}
