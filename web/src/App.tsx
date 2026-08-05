import { Canvas } from '@react-three/fiber';
import { Scene } from './scene/Scene';
import { Pad } from './ui/Pad';
import { DecoPad } from './ui/DecoPad';
import { Hud } from './ui/Hud';
import { ResultHud } from './ui/ResultHud';
import { Gallery } from './ui/Gallery';
import { Tutorial } from './ui/Tutorial';
import { Launch } from './ui/Launch';
import { useUiStore } from './store';

export default function App() {
  const sessionPhase = useUiStore((s) => s.sessionPhase);
  return (
    <div className="app">
      <Canvas
        dpr={[1, 2]}
        flat
        camera={{ position: [0, 0, 8], fov: 45 }}
        gl={{ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true }}
      >
        <Scene />
      </Canvas>
      {sessionPhase === 'live' ? <Pad /> : <DecoPad />}
      <Hud />
      <Launch />
      {sessionPhase === 'result' && <ResultHud />}
      <Gallery />
      <Tutorial />
    </div>
  );
}
