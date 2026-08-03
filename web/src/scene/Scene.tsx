import { Suspense } from 'react';
import { Environment, Lightformer } from '@react-three/drei';
import { ChromeTitle } from './ChromeTitle';
import { BeadFrame } from './BeadFrame';
import { ToyField } from './ToyField';
import { Burst } from './Burst';
import { GradientBg } from './GradientBg';
import { EdgeRipples } from './EdgeRipples';
import { ResultScene } from './ResultScene';
import { useUiStore } from '../store';

export function Scene() {
  const sessionPhase = useUiStore((s) => s.sessionPhase);
  return (
    <>
      <GradientBg />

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

      <BeadFrame />
      {sessionPhase === 'live' ? (
        <>
          <Suspense fallback={null}>
            <ChromeTitle />
          </Suspense>
          <ToyField />
          <Burst />
          <EdgeRipples />
        </>
      ) : (
        <ResultScene />
      )}
    </>
  );
}
