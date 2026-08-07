import { Canvas } from '@react-three/fiber';
import { Scene } from './scene/Scene';
import { Pad } from './ui/Pad';
import { Opening } from './ui/Opening';
import { PlayHud } from './ui/PlayHud';
import { ResultCard } from './ui/ResultCard';
import { Launch } from './ui/Launch';
import { useUiStore } from './store';

// 3화면 (준혁 0807): 오프닝(계절 선택) → 플레이 → 결과.
// 계절을 고르기 전에는 라운드가 무엇이든 오프닝에 머문다 — 팀 없이는 던질 것도 없다.
export default function App() {
  const team = useUiStore((s) => s.team);
  const phase = useUiStore((s) => s.phase);
  const screen = !team ? 'opening' : phase;

  return (
    <div className="app">
      <Canvas
        dpr={[1, 2]}
        flat
        camera={{ position: [0, 0, 8], fov: 45 }}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
      >
        <Scene />
      </Canvas>

      {screen === 'opening' && <Opening />}
      {screen === 'play' && (
        <>
          <Pad />
          <PlayHud />
          <Launch />
        </>
      )}
      {screen === 'result' && <ResultCard />}
    </div>
  );
}
