import { Center, Float, Text3D } from '@react-three/drei';
import { useThree } from '@react-three/fiber';

export function ChromeTitle() {
  const width = useThree((s) => s.viewport.width);
  const height = useThree((s) => s.viewport.height);
  const size = width * 0.185;

  return (
    <Float speed={2} rotationIntensity={0.3} floatIntensity={0.6}>
      <Center position={[0, height / 2 - size * 1.9, 0]}>
        <Text3D
          font="/fonts/gocake.typeface.json"
          size={size}
          height={size * 0.38}
          bevelEnabled
          bevelThickness={size * 0.1}
          bevelSize={size * 0.035}
          bevelSegments={4}
          curveSegments={8}
        >
          DROP
          <meshPhysicalMaterial
            color="#f2f6ff"
            metalness={1}
            roughness={0.06}
            envMapIntensity={1.3}
            clearcoat={1}
            clearcoatRoughness={0.25}
          />
        </Text3D>
      </Center>
    </Float>
  );
}
