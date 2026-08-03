import { Suspense, useMemo } from 'react';
import { Center, Float, Text3D } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { useUiStore } from '../store';

const STICKER_COLORS = ['#ff3fd8', '#ffe83a', '#ffffff', '#7ae7ff', '#ff8a3d'];

function StickerGeometry({ k }: { k: number }) {
  switch (k) {
    case 0:
      return <torusGeometry args={[0.14, 0.065, 12, 24]} />;
    case 1:
      return <sphereGeometry args={[0.14, 24, 24]} />;
    case 2:
      return <boxGeometry args={[0.22, 0.22, 0.22]} />;
    case 3:
      return (
        <capsuleGeometry args={[0.06, 0.24, 6, 12]} />
      );
    default:
      return <octahedronGeometry args={[0.14, 0]} />;
  }
}

// the generation's creature: plush plus-shape, like the UE spring character
function Creature({ y }: { y: number }) {
  return (
    <Float speed={1.6} rotationIntensity={0.25} floatIntensity={0.5}>
      <group position={[0, y, 0]}>
        <mesh>
          <capsuleGeometry args={[0.24, 1.0, 8, 16]} />
          <meshPhysicalMaterial color="#bff0a8" roughness={0.4} clearcoat={0.8} clearcoatRoughness={0.3} envMapIntensity={0.7} />
        </mesh>
        <mesh rotation-z={Math.PI / 2}>
          <capsuleGeometry args={[0.24, 1.0, 8, 16]} />
          <meshPhysicalMaterial color="#bff0a8" roughness={0.4} clearcoat={0.8} clearcoatRoughness={0.3} envMapIntensity={0.7} />
        </mesh>
        <mesh>
          <sphereGeometry args={[0.3, 24, 24]} />
          <meshPhysicalMaterial color="#e8f7d9" roughness={0.35} clearcoat={0.9} clearcoatRoughness={0.2} envMapIntensity={0.8} />
        </mesh>
      </group>
    </Float>
  );
}

export function ResultScene() {
  const result = useUiStore((s) => s.result);
  const gen = useUiStore((s) => s.gen);
  const accent = useUiStore((s) => s.accent);
  const deco = useUiStore((s) => s.deco);
  const width = useThree((s) => s.viewport.width);
  const height = useThree((s) => s.viewport.height);

  const creatureY = height * 0.12;
  const shownGen = result?.gen ?? gen;
  const titleSize = width * 0.16;

  // my drops orbit the creature — the "these were yours" highlight
  const myOrbit = useMemo(() => {
    const mine = result?.mine ?? [];
    return mine.slice(0, 24).map((d, i) => {
      const a = (i / Math.max(1, Math.min(mine.length, 24))) * Math.PI * 2 + 0.4;
      const r = 1.05 + (i % 3) * 0.22;
      return { x: Math.cos(a) * r, y: creatureY + Math.sin(a) * r * 0.8, k: i % 4, s: 0.5 + d.force * 0.5 };
    });
  }, [result, creatureY]);

  return (
    <>
      <Suspense fallback={null}>
        <Center position={[0, height / 2 - titleSize * 1.7, 0]}>
          <Text3D
            font="/fonts/gocake.typeface.json"
            size={titleSize}
            height={titleSize * 0.35}
            bevelEnabled
            bevelThickness={titleSize * 0.1}
            bevelSize={titleSize * 0.035}
            bevelSegments={4}
            curveSegments={8}
          >
            {`GEN ${shownGen}`}
            <meshPhysicalMaterial color="#f2f6ff" metalness={1} roughness={0.06} envMapIntensity={1.3} clearcoat={1} clearcoatRoughness={0.25} />
          </Text3D>
        </Center>
      </Suspense>

      <Creature y={creatureY} />

      {myOrbit.map((o, i) => (
        <mesh key={`mine-${i}`} position={[o.x, o.y, 0.2]} scale={o.s} rotation={[i, i * 0.7, 0]}>
          <StickerGeometry k={o.k} />
          <meshPhysicalMaterial color={accent} roughness={0.2} clearcoat={1} clearcoatRoughness={0.15} envMapIntensity={1} />
        </mesh>
      ))}

      {deco.map((d, i) => (
        <mesh
          key={`deco-${i}`}
          position={[(d.x - 0.5) * width, -(d.y - 0.5) * height, 0.6]}
          scale={d.s}
          rotation={[i * 0.9, i * 0.6, 0]}
        >
          <StickerGeometry k={d.k} />
          <meshPhysicalMaterial
            color={STICKER_COLORS[i % STICKER_COLORS.length]}
            roughness={0.15}
            clearcoat={1}
            clearcoatRoughness={0.1}
            envMapIntensity={1.1}
          />
        </mesh>
      ))}
    </>
  );
}
