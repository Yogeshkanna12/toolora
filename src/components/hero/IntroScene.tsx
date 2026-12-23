"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import { TextGeometry } from "three/examples/jsm/geometries/TextGeometry.js";
import { Font, type FontData } from "three/examples/jsm/loaders/FontLoader.js";

interface SceneProps {
  text: string;
  leaving: boolean;
  onReady: () => void;
  onError: () => void;
}

class ErrorBoundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export default function IntroScene(props: SceneProps) {
  const [font, setFont] = useState<Font | null>(null);
  const { onError } = props;

  useEffect(() => {
    const controller = new AbortController();
    fetch("/fonts/instrument-serif.outlines.json", { signal: controller.signal })
      .then((response) => response.json())
      .then((data: FontData) => setFont(new Font(data)))
      .catch(() => {
        if (!controller.signal.aborted) onError();
      });
    return () => controller.abort();
  }, [onError]);

  return (
    <ErrorBoundary onError={onError}>
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <Canvas style={{ pointerEvents: "none" }} dpr={[1, 2]} camera={{ fov: 32, position: [0, 0, 12] }} gl={{ alpha: true, antialias: true }}>
          <StudioLight />
          {font && <Title {...props} font={font} />}
        </Canvas>
      </div>
    </ErrorBoundary>
  );
}

/** A few softboxes in the dark, baked to an environment map for reflections. */
function StudioLight() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const studio = new THREE.Scene();
    studio.background = new THREE.Color("#07100c");
    const panel = (color: string, strength: number, size: [number, number], position: [number, number, number]) => {
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(...size),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength), side: THREE.DoubleSide }),
      );
      mesh.position.set(...position);
      mesh.lookAt(0, 0, 0);
      studio.add(mesh);
    };
    panel("#ffffff", 9, [9, 2.2], [0, 7, 4]);
    panel("#fff2d8", 5, [2, 8], [-8, 1, 5]);
    panel("#2fae74", 10, [3, 9], [9, 0, 1]);
    panel("#7a5cc4", 6, [12, 2], [0, -7, 2]);
    panel("#d8f3e2", 1.6, [10, 6], [0, 0, 10]);

    const generator = new THREE.PMREMGenerator(gl);
    const target = generator.fromScene(studio, 0.03);
    // eslint-disable-next-line react-hooks/immutability -- three.js scenes are mutable by design
    scene.environment = target.texture;
    return () => {
      scene.environment = null;
      target.dispose();
      generator.dispose();
      studio.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose();
          (object.material as THREE.Material).dispose();
        }
      });
    };
  }, [gl, scene]);

  return (
    <>
      <directionalLight position={[-4, 6, 8]} intensity={1.6} color="#ffffff" />
      <pointLight position={[7, -2, 4]} intensity={70} color="#43c487" />
    </>
  );
}

const easeOut = (t: number) => 1 - Math.pow(1 - THREE.MathUtils.clamp(t, 0, 1), 4);

function Title({ text, font, leaving, onReady }: SceneProps & { font: Font }) {
  const group = useRef<THREE.Group>(null);
  const viewport = useThree((state) => state.viewport);
  const start = useRef<number | null>(null);
  const leaveStart = useRef<number | null>(null);

  const { letters, width } = useMemo(() => {
    const data = font.data as FontData;
    const scale = 1 / data.resolution;
    let cursor = 0;
    const built = [...text].map((character) => {
      const glyph = data.glyphs[character] ?? data.glyphs["?"];
      const advance = glyph.ha * scale;
      const geometry = new TextGeometry(character, {
        font,
        size: 1,
        depth: 0.2,
        curveSegments: 14,
        bevelEnabled: true,
        bevelThickness: 0.035,
        bevelSize: 0.012,
        bevelSegments: 5,
      });
      // Centre each letter on its own axis so that it can turn in place.
      geometry.translate(-advance / 2, 0, -0.1);
      const x = cursor + advance / 2;
      cursor += advance;
      return { geometry, x };
    });
    return { letters: built, width: cursor };
  }, [font, text]);

  const material = useMemo(
    () => new THREE.MeshPhysicalMaterial({
      color: "#cfeedb",
      metalness: 0.92,
      roughness: 0.2,
      clearcoat: 0.6,
      clearcoatRoughness: 0.15,
      envMapIntensity: 1.25,
    }),
    [],
  );

  useEffect(
    () => () => {
      letters.forEach(({ geometry }) => geometry.dispose());
      material.dispose();
    },
    [letters, material],
  );

  useEffect(() => onReady(), [onReady]);

  const scale = Math.min((viewport.width * 0.8) / width, viewport.height * 0.42);

  useFrame(({ clock, camera, pointer }, delta) => {
    const now = clock.elapsedTime;
    start.current ??= now;
    const time = now - start.current;

    group.current?.children.forEach((letter, index) => {
      const progress = easeOut((time - 0.12 * index) / 1.6);
      letter.position.y = (1 - progress) * -0.9;
      letter.position.z = (1 - progress) * -2.2;
      letter.rotation.x = (1 - progress) * 1.35;
      letter.rotation.y = (1 - progress) * -0.7;
      letter.visible = progress > 0.001;
    });

    // A slow push-in with a slight arc, nudged by the pointer.
    const drift = Math.min(time / 6, 1);
    let distance = 13 - 1.6 * easeOut(drift);
    if (leaving) {
      leaveStart.current ??= now;
      const out = (now - leaveStart.current) / 0.85;
      distance -= 7 * out * out;
    }
    const damping = 1 - Math.exp(-delta * 2.5);
    camera.position.x += (-1.5 + 2.3 * easeOut(drift) + pointer.x * 0.5 - camera.position.x) * damping;
    camera.position.y += (0.35 + pointer.y * 0.3 - camera.position.y) * damping;
    camera.position.z = distance;
    camera.lookAt(0, 0.1, 0);
  });

  return (
    <group ref={group} scale={scale} position={[(-width * scale) / 2, -scale * 0.12, 0]}>
      {letters.map(({ geometry, x }, index) => (
        <mesh key={index} geometry={geometry} material={material} position-x={x} />
      ))}
    </group>
  );
}
