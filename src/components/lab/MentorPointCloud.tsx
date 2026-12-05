"use client";

import React, { useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";

interface MentorPointCloudProps {
  reducedMotion: boolean;
  isEvaluating: boolean;
  isCompleted: boolean;
}

class MentorWebGLErrorBoundary extends React.Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { fallback: React.ReactNode; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

function isWebGLAvailable(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext("webgl2") || canvas.getContext("webgl"))
    );
  } catch {
    return false;
  }
}

function mulberry32(seed: number) {
  let a = seed;
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface BustPointData {
  startPositions: Float32Array;
  targetPositions: Float32Array;
  colors: Float32Array;
  sizes: Float32Array;
  randoms: Float32Array;
  count: number;
}

function generateMentorBustPoints(): BustPointData {
  const rand = mulberry32(20261205);
  const total = 7200;

  const startPositions = new Float32Array(total * 3);
  const targetPositions = new Float32Array(total * 3);
  const colors = new Float32Array(total * 3);
  const sizes = new Float32Array(total);
  const randoms = new Float32Array(total);

  const cream = new THREE.Color("#F5EFE6");
  const teal = new THREE.Color("#5EEAD4");
  const sage = new THREE.Color("#6EE7B7");
  const slate = new THREE.Color("#94A3B8");
  const tmpColor = new THREE.Color();

  let idx = 0;
  const pushPoint = (
    x: number,
    y: number,
    z: number,
    color: THREE.Color,
    size: number
  ) => {
    if (idx >= total) return;
    const i3 = idx * 3;
    targetPositions[i3] = x;
    targetPositions[i3 + 1] = y;
    targetPositions[i3 + 2] = z;

    // Dispersed spherical cloud for assembly intro
    const theta = rand() * Math.PI * 2;
    const phi = Math.acos(2 * rand() - 1);
    const radius = 2.2 + rand() * 2.4;
    startPositions[i3] = radius * Math.sin(phi) * Math.cos(theta);
    startPositions[i3 + 1] = radius * Math.cos(phi) * 0.7;
    startPositions[i3 + 2] = radius * Math.sin(phi) * Math.sin(theta);

    colors[i3] = color.r;
    colors[i3 + 1] = color.g;
    colors[i3 + 2] = color.b;

    sizes[idx] = size;
    randoms[idx] = rand();
    idx++;
  };

  // 1. Stylized male head & jawline (2600 pts)
  for (let i = 0; i < 2600; i++) {
    const u = rand() * Math.PI * 2;
    const v = rand() * 2 - 1; // -1 (chin) to +1 (top)
    const y = v * 0.47 + 0.04;

    // Angular masculine jaw shaping
    let rx = 0.355;
    let rz = 0.39;
    if (y < -0.05) {
      const t = Math.min(1, (-0.05 - y) / 0.42);
      rx = 0.355 * (1 - t * 0.48);
      rz = 0.39 * (1 - t * 0.36);
    }
    const rFactor = Math.sqrt(Math.max(0.04, 1 - v * v * 0.88));
    let x = Math.cos(u) * rx * rFactor;
    let z = Math.sin(u) * rz * rFactor;

    // Subtle brow & nose bridge contour (abstract, non-uncanny)
    if (z > 0.2 && Math.abs(x) < 0.05 && y > -0.1 && y < 0.17) {
      z += 0.045 * (1 - Math.abs(x) / 0.05);
    }
    if (z > 0.22 && y > 0.14 && y < 0.23 && Math.abs(x) < 0.25) {
      z += 0.022;
    }

    // Slight jawline squareness
    if (y < -0.08 && y > -0.32 && Math.abs(x) > 0.14) {
      x *= 1.06;
    }

    tmpColor.copy(cream).lerp(slate, 0.25 + rand() * 0.25);
    pushPoint(x, y, z, tmpColor, 0.85 + rand() * 0.55);
  }

  // 2. Short, slightly wavy hair (1800 pts)
  for (let i = 0; i < 1800; i++) {
    const u = rand() * Math.PI * 2;
    const v = 0.18 + rand() * 0.82; // upper hemisphere + temples
    let y = v * 0.49 + 0.06;
    const rFactor = Math.sqrt(Math.max(0.02, 1 - v * v * 0.84));
    const wave =
      0.028 * Math.sin(u * 7.0 + v * 11.0) +
      0.014 * Math.cos(u * 13.0 - v * 6.0);

    let x = Math.cos(u) * (0.375 + wave) * rFactor;
    let z = Math.sin(u) * (0.415 + wave) * rFactor;

    // Keep forehead open (swept short male hairline)
    if (z > 0.19 && y < 0.34 && Math.abs(x) < 0.24) {
      y < 0.26 ? (z -= 0.04) : (y += 0.06);
      x *= 0.98;
    }

    tmpColor.copy(sage).lerp(cream, 0.35 + rand() * 0.35);
    pushPoint(x, y, z, tmpColor, 0.9 + rand() * 0.65);
  }

  // 3. Sleek futuristic visor / lens band (650 pts)
  for (let i = 0; i < 650; i++) {
    const t = (rand() - 0.5) * 2; // -1 .. 1 across brow
    const x = t * 0.33;
    const y = 0.11 + (rand() - 0.5) * 0.075;
    const z = 0.365 * Math.cos(t * 0.95) + 0.035;

    tmpColor.copy(teal).lerp(cream, rand() * 0.25);
    pushPoint(x, y, z, tmpColor, 1.05 + rand() * 0.55);
  }

  // 4. Neck, structured collar & broad male shoulders (2150 pts)
  for (let i = 0; i < total - 2600 - 1800 - 650; i++) {
    const section = rand();
    if (section < 0.22) {
      // Neck
      const u = rand() * Math.PI * 2;
      const y = -0.38 - rand() * 0.38;
      const x = Math.cos(u) * 0.165;
      const z = Math.sin(u) * 0.165;
      tmpColor.copy(slate).lerp(cream, 0.35);
      pushPoint(x, y, z, tmpColor, 0.8 + rand() * 0.45);
    } else if (section < 0.42) {
      // Structured collar
      const u = rand() * Math.PI * 2;
      const y = -0.64 - rand() * 0.18;
      const rExpand = 0.21 + (-0.64 - y) * 0.22;
      const x = Math.cos(u) * rExpand;
      const z = Math.sin(u) * (rExpand * 0.92);
      tmpColor.copy(teal).lerp(slate, 0.55);
      pushPoint(x, y, z, tmpColor, 0.95 + rand() * 0.5);
    } else {
      // Broad shoulders & upper chest
      const u = rand() * Math.PI * 2;
      const t = rand(); // 0 (top collar) -> 1 (lower bust)
      const y = -0.76 - t * 0.68;
      const shoulderWidth = 0.26 + Math.pow(t, 0.62) * 0.66;
      const chestDepth = 0.21 + Math.pow(t, 0.7) * 0.14;
      const x = Math.cos(u) * shoulderWidth;
      const z = Math.sin(u) * chestDepth;
      tmpColor.copy(slate).lerp(teal, 0.12 + (1 - t) * 0.18);
      pushPoint(x, y, z, tmpColor, 0.78 + rand() * 0.55);
    }
  }

  return {
    startPositions,
    targetPositions,
    colors,
    sizes,
    randoms,
    count: idx,
  };
}

const VERTEX_SHADER = `
  attribute vec3 aStartPos;
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aRandom;

  uniform float uTime;
  uniform float uAssemble;
  uniform float uSweep;
  uniform vec2 uPointer;
  uniform float uEvaluating;
  uniform float uPixelRatio;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vHighlight;

  void main() {
    float ease = 1.0 - pow(1.0 - uAssemble, 3.0);
    vec3 pos = mix(aStartPos, position, ease);

    // Subtle calm breathing once assembled
    float breath = sin(uTime * 1.15 + pos.y * 1.5) * 0.008 * ease;
    pos.y += breath;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    // Cursor-driven rim light
    vec2 screenPos = pos.xy * 0.75;
    float pointerDist = length(screenPos - uPointer * vec2(0.9, 0.7));
    float cursorLight = exp(-pointerDist * 1.8) * 0.55;

    // One-time diagonal shine sweep after assembly
    float sweepCoord = (pos.x * 0.5 + pos.y * 0.85);
    float sweepDist = abs(sweepCoord - uSweep);
    float sweepGlow = smoothstep(0.35, 0.0, sweepDist) * step(-1.8, uSweep) * step(uSweep, 1.8);

    // Periodic gentle glints on sparse points
    float glintWave = sin(uTime * (1.2 + uEvaluating * 1.4) + aRandom * 48.0);
    float glint = smoothstep(0.94, 1.0, glintWave) * 0.65;

    vColor = aColor;
    vHighlight = clamp(cursorLight + sweepGlow * 0.85 + glint, 0.0, 1.1);
    vAlpha = mix(0.2, 0.68, ease);

    float sizeBoost = 1.0 + sweepGlow * 0.4 + glint * 0.3;
    gl_PointSize = (aSize * sizeBoost * 10.5 * uPixelRatio) / max(1.0, -mvPosition.z);
  }
`;

const FRAGMENT_SHADER = `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vHighlight;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float dist = length(uv);
    if (dist > 0.5) discard;

    float core = smoothstep(0.5, 0.08, dist);
    vec3 highlightTint = vec3(0.96, 0.94, 0.90);
    vec3 finalColor = mix(vColor, highlightTint, clamp(vHighlight * 0.55, 0.0, 0.75));
    float alpha = core * vAlpha * (0.78 + vHighlight * 0.25);

    gl_FragColor = vec4(finalColor, alpha);
  }
`;

function DustParticles({ reducedMotion }: { reducedMotion: boolean }) {
  const ref = useRef<THREE.Points>(null);
  const { positions } = useMemo(() => {
    const rand = mulberry32(9911);
    const count = 150;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      arr[i * 3] = (rand() - 0.5) * 6.5;
      arr[i * 3 + 1] = (rand() - 0.5) * 4.5;
      arr[i * 3 + 2] = (rand() - 0.5) * 3.5 - 0.8;
    }
    return { positions: arr };
  }, []);

  useFrame((state) => {
    if (!ref.current || reducedMotion) return;
    ref.current.rotation.y = state.clock.elapsedTime * 0.025;
  });

  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        size={0.022}
        color="#94A3B8"
        transparent
        opacity={0.35}
        sizeAttenuation
        depthWrite={false}
      />
    </points>
  );
}

function MentorBustScene({
  reducedMotion,
  isEvaluating,
  onAssembleProgress,
}: {
  reducedMotion: boolean;
  isEvaluating: boolean;
  onAssembleProgress: (p: number) => void;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const materialRef = useRef<THREE.ShaderMaterial>(null);
  const assembleRef = useRef(reducedMotion ? 1 : 0);
  const sweepRef = useRef(reducedMotion ? 2.5 : -2.2);
  const reportedDoneRef = useRef(reducedMotion);
  const { pointer, gl } = useThree();

  const bust = useMemo(() => generateMentorBustPoints(), []);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uAssemble: { value: reducedMotion ? 1 : 0 },
      uSweep: { value: reducedMotion ? 2.5 : -2.2 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uEvaluating: { value: 0 },
      uPixelRatio: { value: Math.min(gl.getPixelRatio(), 2) },
    }),
    [gl, reducedMotion]
  );

  useFrame((state, delta) => {
    if (!materialRef.current || !groupRef.current) return;

    materialRef.current.uniforms.uTime!.value = state.clock.elapsedTime;
    materialRef.current.uniforms.uEvaluating!.value = isEvaluating ? 1.0 : 0.0;

    if (assembleRef.current < 1) {
      assembleRef.current = Math.min(1, assembleRef.current + delta * 0.72);
      materialRef.current.uniforms.uAssemble!.value = assembleRef.current;
      onAssembleProgress(assembleRef.current);
    } else if (!reportedDoneRef.current) {
      reportedDoneRef.current = true;
      onAssembleProgress(1);
    }

    // One-time shine sweep after assembly
    if (assembleRef.current >= 0.98 && sweepRef.current < 2.2) {
      sweepRef.current += delta * 2.1;
      materialRef.current.uniforms.uSweep!.value = sweepRef.current;
    }

    // Gentle cursor-driven light & head tracking
    const targetX = reducedMotion ? 0 : pointer.x;
    const targetY = reducedMotion ? 0 : pointer.y;

    const uPtr = materialRef.current.uniforms.uPointer!.value as THREE.Vector2;
    uPtr.x += (targetX - uPtr.x) * Math.min(1, delta * 5);
    uPtr.y += (targetY - uPtr.y) * Math.min(1, delta * 5);

    if (!reducedMotion) {
      const targetRotY = targetX * 0.16;
      const targetRotX = -targetY * 0.08;
      groupRef.current.rotation.y +=
        (targetRotY - groupRef.current.rotation.y) * Math.min(1, delta * 3.5);
      groupRef.current.rotation.x +=
        (targetRotX - groupRef.current.rotation.x) * Math.min(1, delta * 3.5);
    }
  });

  return (
    <>
      <DustParticles reducedMotion={reducedMotion} />
      <group ref={groupRef} position={[0, 0.25, 0]}>
        <points>
          <bufferGeometry>
            <bufferAttribute
              attach="attributes-position"
              args={[bust.targetPositions, 3]}
            />
            <bufferAttribute
              attach="attributes-aStartPos"
              args={[bust.startPositions, 3]}
            />
            <bufferAttribute
              attach="attributes-aColor"
              args={[bust.colors, 3]}
            />
            <bufferAttribute
              attach="attributes-aSize"
              args={[bust.sizes, 1]}
            />
            <bufferAttribute
              attach="attributes-aRandom"
              args={[bust.randoms, 1]}
            />
          </bufferGeometry>
          <shaderMaterial
            ref={materialRef}
            vertexShader={VERTEX_SHADER}
            fragmentShader={FRAGMENT_SHADER}
            uniforms={uniforms}
            transparent
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </points>
      </group>
    </>
  );
}

function MentorFallbackSvg() {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center bg-[radial-gradient(circle_at_center,rgba(94,234,212,0.08),transparent_65%)] p-6">
      <svg
        viewBox="0 0 180 200"
        className="h-48 w-44 text-[#5EEAD4]"
        aria-label="Stylized point-cloud AI mentor silhouette"
      >
        <circle
          cx="90"
          cy="64"
          r="30"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeDasharray="2 4"
        />
        <path
          d="M66 58 Q90 52 114 58"
          fill="none"
          stroke="#5EEAD4"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path
          d="M40 165 C40 120 64 108 90 108 C116 108 140 120 140 165"
          fill="none"
          stroke="#94A3B8"
          strokeWidth="1.5"
          strokeDasharray="2 4"
        />
      </svg>
      <p className="mt-2 text-xs text-[#94A3B8]">
        MIDWAY AI Mentor (2D Fallback Mode)
      </p>
    </div>
  );
}

export function MentorPointCloud({
  reducedMotion,
  isEvaluating,
  isCompleted,
}: MentorPointCloudProps) {
  const [webglOk] = useState<boolean>(() => isWebGLAvailable());
  const [assembleProgress, setAssembleProgress] = useState<number>(
    reducedMotion ? 1 : 0
  );

  if (!webglOk) {
    return <MentorFallbackSvg />;
  }

  const effectiveProgress = reducedMotion ? 1 : assembleProgress;
  const pct = Math.round(effectiveProgress * 100);

  return (
    <MentorWebGLErrorBoundary fallback={<MentorFallbackSvg />}>
      <div className="relative h-full w-full select-none">
        <Canvas
          dpr={[1, 1.75]}
          camera={{ position: [0, 0.05, 3.1], fov: 38 }}
          gl={{ antialias: true, alpha: true }}
        >
          <MentorBustScene
            reducedMotion={reducedMotion}
            isEvaluating={isEvaluating}
            onAssembleProgress={setAssembleProgress}
          />
        </Canvas>

        {/* Subtle loading ring during dot assembly */}
        {effectiveProgress < 0.99 && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="flex flex-col items-center gap-2">
              <div className="relative h-11 w-11">
                <svg className="h-11 w-11 -rotate-90" viewBox="0 0 36 36">
                  <circle
                    cx="18"
                    cy="18"
                    r="15"
                    fill="none"
                    stroke="rgba(148,163,184,0.2)"
                    strokeWidth="2"
                  />
                  <circle
                    cx="18"
                    cy="18"
                    r="15"
                    fill="none"
                    stroke="#5EEAD4"
                    strokeWidth="2"
                    strokeDasharray="94.2"
                    strokeDashoffset={94.2 * (1 - effectiveProgress)}
                    strokeLinecap="round"
                  />
                </svg>
              </div>
              <span className="font-mono-num text-[11px] tracking-wider text-[#94A3B8]">
                {pct}%
              </span>
            </div>
          </div>
        )}

        {/* Quiet stage status */}
        <div className="pointer-events-none absolute left-4 top-3 flex items-center gap-2 text-[11px] text-[#94A3B8]">
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              isEvaluating
                ? "animate-pulse bg-[#FBBF24]"
                : isCompleted
                  ? "bg-[#5EEAD4]"
                  : "bg-[#5EEAD4]/70"
            }`}
          />
          <span className="tracking-wide uppercase">
            {isEvaluating
              ? "Evaluating reasoning"
              : isCompleted
                ? "Session complete"
                : "Socratic Mentor Active"}
          </span>
        </div>
      </div>
    </MentorWebGLErrorBoundary>
  );
}
