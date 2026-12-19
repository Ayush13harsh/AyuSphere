"use client";
// The 3D hero: a breathing "care sphere" with a heartbeat pulse, orbit rings
// and a drifting particle field. It is loaded only in the browser (see
// OrbStage) and pauses when it is off screen or the tab is hidden.
import { useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";

const vertex = /* glsl */ `
  uniform float uTime;
  uniform float uPulse;
  varying vec3 vNormal;
  varying vec3 vView;
  varying float vNoise;
  // Cheap 3D value noise, enough for a soft organic surface.
  float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float noise(vec3 p) {
    vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  void main() {
    float n = noise(normal * 2.2 + uTime * 0.35) * 0.6 + noise(normal * 4.5 - uTime * 0.2) * 0.4;
    vNoise = n;
    vec3 pos = position + normal * (n * 0.16 + uPulse * 0.07);
    vec4 world = modelViewMatrix * vec4(pos, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vView = normalize(-world.xyz);
    gl_Position = projectionMatrix * world;
  }
`;
const fragment = /* glsl */ `
  uniform vec3 uCore;
  uniform vec3 uEdge;
  uniform vec3 uHot;
  uniform float uPulse;
  varying vec3 vNormal;
  varying vec3 vView;
  varying float vNoise;
  void main() {
    float fresnel = pow(1.0 - max(dot(vNormal, vView), 0.0), 2.4);
    vec3 color = mix(uCore, uEdge, fresnel);
    color = mix(color, uHot, smoothstep(0.62, 0.95, vNoise) * 0.55);
    color += uEdge * uPulse * 0.35 * fresnel;
    gl_FragColor = vec4(color, 0.92 * (0.55 + fresnel * 0.6));
  }
`;

// A heartbeat: two quick beats, then rest (about 68 bpm).
function heartbeat(t) {
  const p = (t % 0.88) / 0.88;
  const beat = (c, w) => Math.exp(-((p - c) ** 2) / w);
  return beat(0.08, 0.0018) + beat(0.24, 0.0026) * 0.6;
}

function Core({ palette, still, detail }) {
  const mesh = useRef();
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uPulse: { value: 0 },
      uCore: { value: new THREE.Color(palette.core) },
      uEdge: { value: new THREE.Color(palette.edge) },
      uHot: { value: new THREE.Color(palette.hot) },
    }),
    [palette],
  );
  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    const pulse = still ? 0 : heartbeat(t);
    uniforms.uTime.value = still ? 1.2 : t;
    uniforms.uPulse.value = pulse;
    if (mesh.current) {
      const s = 1 + pulse * 0.045;
      mesh.current.scale.setScalar(s);
      if (!still) mesh.current.rotation.y += delta * 0.12;
    }
  });
  return (
    <mesh ref={mesh}>
      <icosahedronGeometry args={[1, detail]} />
      <shaderMaterial
        vertexShader={vertex}
        fragmentShader={fragment}
        uniforms={uniforms}
        transparent
        depthWrite={false}
      />
    </mesh>
  );
}

function Rings({ color, sat, still }) {
  const group = useRef();
  useFrame((_, delta) => {
    if (still || !group.current) return;
    group.current.children.forEach((ring, i) => {
      ring.rotation.z += delta * (0.18 + i * 0.09) * (i % 2 ? -1 : 1);
    });
  });
  const rings = [
    [1.55, [1.2, 0.3, 0]],
    [1.85, [0.4, 1.0, 0.3]],
    [2.15, [1.6, -0.6, 0.2]],
  ];
  return (
    <group ref={group}>
      {rings.map(([r, rot], i) => (
        <mesh key={i} rotation={rot}>
          <torusGeometry args={[r, 0.006 + i * 0.002, 8, 160]} />
          <meshBasicMaterial color={color} transparent opacity={0.55 - i * 0.12} />
        </mesh>
      ))}
      {/* Satellites riding the rings: contacts, hospitals, ID. */}
      {rings.map(([r, rot], i) => (
        <group key={"s" + i} rotation={rot}>
          <mesh position={[r, 0, 0]}>
            <sphereGeometry args={[0.055, 16, 16]} />
            <meshBasicMaterial color={i === 1 ? sat : color} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Particles({ count, color, still }) {
  const points = useRef();
  const positions = useMemo(() => {
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = 2.4 + Math.random() * 3.2;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      arr[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      arr[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta) * 0.7;
      arr[i * 3 + 2] = r * Math.cos(phi);
    }
    return arr;
  }, [count]);
  useFrame((_, delta) => {
    if (!still && points.current) points.current.rotation.y -= delta * 0.03;
  });
  return (
    <points ref={points}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial color={color} size={0.028} sizeAttenuation transparent opacity={0.75} depthWrite={false} />
    </points>
  );
}

// Follow the pointer a little, for depth.
function Parallax({ children, still }) {
  const group = useRef();
  const { pointer } = useThree();
  useFrame(() => {
    if (still || !group.current) return;
    group.current.rotation.x += (pointer.y * 0.25 - group.current.rotation.x) * 0.05;
    group.current.rotation.y += (pointer.x * 0.35 - group.current.rotation.y) * 0.05;
  });
  return <group ref={group}>{children}</group>;
}

const palettes = {
  dark: { core: "#0b1240", edge: "#8fb4ff", hot: "#c084fc", ring: "#8ea2ff", dust: "#b5c8ff", sat: "#ff7a8a" },
  light: { core: "#3b4fe0", edge: "#e3e9ff", hot: "#b693ff", ring: "#5468ff", dust: "#6d7fe8", sat: "#e0445d" },
};

export default function HealthOrb({ active = true, still = false, theme = "dark", dense = true, onReady }) {
  const palette = palettes[theme] || palettes.dark;
  return (
    <Canvas
      dpr={[1, dense ? 1.75 : 1.25]}
      camera={{ position: [0, 0, 5.4], fov: 42 }}
      gl={{ antialias: dense, alpha: true, powerPreference: "low-power" }}
      frameloop={active && !still ? "always" : "demand"}
      aria-hidden="true"
      onCreated={() => onReady?.()}
    >
      <Parallax still={still}>
        <Core palette={palette} still={still} detail={dense ? 40 : 20} />
        <Rings color={palette.ring} sat={palette.sat} still={still} />
        <Particles count={dense ? 520 : 200} color={palette.dust} still={still} />
      </Parallax>
    </Canvas>
  );
}
