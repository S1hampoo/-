import { Canvas } from '@react-three/fiber';
import { Scene } from './scene/Scene';
import { Pad } from './ui/Pad';
import { Hud } from './ui/Hud';

export default function App() {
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
      <Pad />
      <Hud />
    </div>
  );
}
