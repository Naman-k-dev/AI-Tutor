"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { generateSculptedMaleBustPoints } from "@/lib/three/male-bust-sampler";

interface MentorPointCloudProps {
  reducedMotion: boolean;
  isEvaluating: boolean;
  isCompleted: boolean;
  onParticleCountChange?: (count: number) => void;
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

function getAdaptiveParticleCount(): number {
  if (typeof window === "undefined") return 28000;
  const isSmallViewport = window.innerWidth < 1024;
  const lowCores =
    typeof navigator !== "undefined" &&
    typeof navigator.hardwareConcurrency === "number" &&
    navigator.hardwareConcurrency <= 4;
  return isSmallViewport || lowCores ? 28000 : 66000;
}

const VERTEX_SHADER = `
  attribute vec3 aRingPos;
  attribute vec3 aNormal;
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aRandom;
  attribute float aPart;

  uniform float uTime;
  uniform float uAssemble;
  uniform float uSweep;
  uniform vec2 uPointer;
  uniform float uEvaluating;
  uniform float uPixelRatio;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vShade;

  void main() {
    // Staggered smooth cubic ease for ring-to-character assembly
    float delay = aRandom * 0.28;
    float localT = clamp((uAssemble - delay) / (1.0 - delay), 0.0, 1.0);
    float ease = 1.0 - pow(1.0 - localT, 3.0);

    vec3 pos = mix(aRingPos, position, ease);

    // Very gentle breathing motion once assembled
    float breath = sin(uTime * 1.05 + pos.y * 1.4) * 0.0055 * ease;
    pos.y += breath;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    // World-space normal lighting & rim shading
    vec3 viewNormal = normalize(normalMatrix * aNormal);
    vec3 viewDir = normalize(-mvPosition.xyz);

    // Key directional light from upper-left-front
    vec3 keyDir = normalize(vec3(-0.45 + uPointer.x * 0.55, 0.55 + uPointer.y * 0.35, 0.8));
    float diffuse = max(0.0, dot(viewNormal, keyDir));

    // Rim lighting on silhouette edges
    float facing = max(0.0, dot(viewNormal, viewDir));
    float rim = pow(1.0 - facing, 2.5) * 0.52;

    // Cursor-driven local light attenuation
    vec2 screenPos = pos.xy * 0.8;
    float ptrDist = length(screenPos - uPointer * vec2(0.85, 0.7));
    float cursorGlow = exp(-ptrDist * 1.65) * 0.36;

    // One-time controlled diagonal light sweep after assembly
    float sweepCoord = pos.x * 0.55 + pos.y * 0.85;
    float sweepBand = smoothstep(0.28, 0.0, abs(sweepCoord - uSweep))
      * step(-1.7, uSweep) * step(uSweep, 1.7);

    // Subtle periodic visor lens glint (aPart == 4.0)
    float isVisorLens = step(3.5, aPart);
    float glintCycle = mod(uTime * 0.45, 5.0);
    float visorSweep = smoothstep(0.14, 0.0, abs((pos.x + 0.45) - glintCycle * 0.35)) * isVisorLens * 0.55;

    // Evaluating pulse & subtle crispness on visor frame/lens
    float isVisor = step(2.5, aPart);
    float evalPulse = isVisor * uEvaluating * (0.15 + 0.15 * sin(uTime * 3.5));

    // Clearly attenuate back-facing points to preserve sculptural depth
    float frontVisibility = smoothstep(-0.25, 0.35, facing);

    vColor = aColor;
    vShade = clamp(0.24 + diffuse * 0.68 + rim + cursorGlow + sweepBand * 0.55 + visorSweep + evalPulse + isVisor * 0.14, 0.15, 1.18);
    vAlpha = mix(0.35, 0.88, ease) * mix(0.22, 1.0, frontVisibility);

    // Depth-aware point sizing (smaller, crisp points at 66k density)
    float baseScale = mix(5.8, 5.1, step(0.5, uPixelRatio - 1.2));
    float sizeBoost = 1.0 + sweepBand * 0.22 + visorSweep * 0.25;
    gl_PointSize = (aSize * sizeBoost * baseScale * uPixelRatio) / max(1.0, -mvPosition.z);
  }
`;

const FRAGMENT_SHADER = `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vShade;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float dist2 = dot(uv, uv);
    if (dist2 > 0.25) discard;

    // Soft Gaussian sprite falloff without harsh edges or blowout
    float gauss = exp(-dist2 * 14.0);
    vec3 creamHighlight = vec3(0.94, 0.90, 0.78);
    vec3 litColor = vColor * vShade;
    litColor = mix(litColor, creamHighlight, clamp((vShade - 0.85) * 0.65, 0.0, 0.55));

    float alpha = gauss * vAlpha;
    if (alpha < 0.025) discard;

    gl_FragColor = vec4(litColor, alpha);
  }
`;

function DustParticles({
  count,
  reducedMotion,
  isPaused,
}: {
  count: number;
  reducedMotion: boolean;
  isPaused: boolean;
}) {
  const ref = useRef<THREE.Points>(null);
  const positions = useMemo(() => {
    const arr = new Float32Array(count * 3);
    let seed = 4421;
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < count; i++) {
      arr[i * 3] = (nextRand() - 0.5) * 5.2;
      arr[i * 3 + 1] = (nextRand() - 0.5) * 3.8;
      arr[i * 3 + 2] = (nextRand() - 0.5) * 2.8 - 0.6;
    }
    return arr;
  }, [count]);

  useFrame((state) => {
    if (!ref.current || reducedMotion || isPaused) return;
    ref.current.rotation.y = state.clock.elapsedTime * 0.018;
  });

  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        size={0.016}
        color="#C9D4B8"
        transparent
        opacity={0.28}
        sizeAttenuation
        depthWrite={false}
      />
    </points>
  );
}

function MentorBustScene({
  particleCount,
  reducedMotion,
  isEvaluating,
  isPaused,
  onAssembleProgress,
}: {
  particleCount: number;
  reducedMotion: boolean;
  isEvaluating: boolean;
  isPaused: boolean;
  onAssembleProgress: (p: number) => void;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const materialRef = useRef<THREE.ShaderMaterial>(null);
  const assembleRef = useRef(reducedMotion ? 1 : 0);
  const sweepRef = useRef(reducedMotion ? 2.4 : -1.9);
  const reportedDoneRef = useRef(reducedMotion);
  const { pointer, gl } = useThree();

  const bust = useMemo(
    () => generateSculptedMaleBustPoints(particleCount),
    [particleCount]
  );

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uAssemble: { value: reducedMotion ? 1 : 0 },
      uSweep: { value: reducedMotion ? 2.4 : -1.9 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uEvaluating: { value: 0 },
      uPixelRatio: { value: Math.min(gl.getPixelRatio(), 2) },
    }),
    [gl, reducedMotion]
  );

  useFrame((state, delta) => {
    if (!materialRef.current || !groupRef.current || isPaused) return;

    const clampedDelta = Math.min(delta, 0.05);
    materialRef.current.uniforms.uTime!.value = state.clock.elapsedTime;
    materialRef.current.uniforms.uEvaluating!.value = isEvaluating ? 1.0 : 0.0;

    // 2.6-second ring-to-character assembly
    if (assembleRef.current < 1) {
      assembleRef.current = Math.min(
        1,
        assembleRef.current + clampedDelta / 2.6
      );
      materialRef.current.uniforms.uAssemble!.value = assembleRef.current;
      onAssembleProgress(assembleRef.current);
    } else if (!reportedDoneRef.current) {
      reportedDoneRef.current = true;
      onAssembleProgress(1);
    }

    // One controlled diagonal light sweep after assembly
    if (assembleRef.current >= 0.96 && sweepRef.current < 2.1) {
      sweepRef.current += clampedDelta * 1.9;
      materialRef.current.uniforms.uSweep!.value = sweepRef.current;
    }

    const targetX = reducedMotion ? 0 : pointer.x;
    const targetY = reducedMotion ? 0 : pointer.y;

    const uPtr = materialRef.current.uniforms.uPointer!.value as THREE.Vector2;
    uPtr.x += (targetX - uPtr.x) * Math.min(1, clampedDelta * 4.5);
    uPtr.y += (targetY - uPtr.y) * Math.min(1, clampedDelta * 4.5);

    if (!reducedMotion) {
      const idleYaw = Math.sin(state.clock.elapsedTime * 0.4) * 0.025;
      const targetRotY = targetX * 0.14 + idleYaw;
      const targetRotX = -targetY * 0.06;
      groupRef.current.rotation.y +=
        (targetRotY - groupRef.current.rotation.y) *
        Math.min(1, clampedDelta * 3.2);
      groupRef.current.rotation.x +=
        (targetRotX - groupRef.current.rotation.x) *
        Math.min(1, clampedDelta * 3.2);
    }
  });

  return (
    <>
      <DustParticles
        count={particleCount > 40000 ? 220 : 100}
        reducedMotion={reducedMotion}
        isPaused={isPaused}
      />
      <group ref={groupRef} position={[0, 0.28, 0]}>
        <points>
          <bufferGeometry>
            <bufferAttribute
              attach="attributes-position"
              args={[bust.positions, 3]}
            />
            <bufferAttribute
              attach="attributes-aRingPos"
              args={[bust.ringPositions, 3]}
            />
            <bufferAttribute
              attach="attributes-aNormal"
              args={[bust.normals, 3]}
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
            <bufferAttribute
              attach="attributes-aPart"
              args={[bust.partIds, 1]}
            />
          </bufferGeometry>
          <shaderMaterial
            ref={materialRef}
            vertexShader={VERTEX_SHADER}
            fragmentShader={FRAGMENT_SHADER}
            uniforms={uniforms}
            transparent
            depthTest
            depthWrite
            blending={THREE.NormalBlending}
          />
        </points>
      </group>
    </>
  );
}

function MentorFallbackSvg() {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center bg-[radial-gradient(circle_at_center,rgba(127,168,163,0.08),transparent_65%)] p-6">
      <svg
        viewBox="0 0 180 200"
        className="h-48 w-44 text-[#C9D4B8]"
        aria-label="Sculpted point-cloud AI mentor silhouette"
      >
        <ellipse
          cx="90"
          cy="66"
          rx="27"
          ry="34"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeDasharray="2 4"
        />
        <path
          d="M65 59 Q90 53 115 59"
          fill="none"
          stroke="#7FA8A3"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path
          d="M36 172 C38 124 64 110 90 110 C116 110 142 124 144 172"
          fill="none"
          stroke="#9BA490"
          strokeWidth="1.5"
          strokeDasharray="2 4"
        />
      </svg>
      <p className="mt-2 text-xs text-[#9BA490]">
        MIDWAY AI Mentor (2D Fallback Mode)
      </p>
    </div>
  );
}

export function MentorPointCloud({
  reducedMotion,
  isEvaluating,
  isCompleted,
  onParticleCountChange,
}: MentorPointCloudProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [webglOk] = useState<boolean>(() => isWebGLAvailable());
  const [particleCount] = useState<number>(() => getAdaptiveParticleCount());
  const [assembleProgress, setAssembleProgress] = useState<number>(
    reducedMotion ? 1 : 0
  );
  const [isVisible, setIsVisible] = useState(true);
  const [isTabActive, setIsTabActive] = useState(true);

  useEffect(() => {
    onParticleCountChange?.(particleCount);
  }, [particleCount, onParticleCountChange]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const onVis = () => setIsTabActive(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]) setIsVisible(entries[0].isIntersecting);
      },
      { threshold: 0.05 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  if (!webglOk) {
    return <MentorFallbackSvg />;
  }

  const effectiveProgress = reducedMotion ? 1 : assembleProgress;
  const pct = Math.round(effectiveProgress * 100);
  const isPaused = !isVisible || !isTabActive;

  return (
    <MentorWebGLErrorBoundary fallback={<MentorFallbackSvg />}>
      <div
        ref={containerRef}
        className="relative h-full w-full select-none"
      >
        <Canvas
          dpr={[1, 1.75]}
          camera={{ position: [0, 0.02, 2.85], fov: 36 }}
          gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
        >
          <MentorBustScene
            particleCount={particleCount}
            reducedMotion={reducedMotion}
            isEvaluating={isEvaluating}
            isPaused={isPaused}
            onAssembleProgress={setAssembleProgress}
          />
        </Canvas>

        {/* Circular loading ring during 2.6s ring-to-character assembly */}
        {effectiveProgress < 0.99 && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="flex flex-col items-center gap-2">
              <svg className="h-11 w-11 -rotate-90" viewBox="0 0 36 36">
                <circle
                  cx="18"
                  cy="18"
                  r="15"
                  fill="none"
                  stroke="rgba(201,212,184,0.18)"
                  strokeWidth="1.5"
                />
                <circle
                  cx="18"
                  cy="18"
                  r="15"
                  fill="none"
                  stroke="#7FA8A3"
                  strokeWidth="1.5"
                  strokeDasharray="94.2"
                  strokeDashoffset={94.2 * (1 - effectiveProgress)}
                  strokeLinecap="round"
                />
              </svg>
              <span className="font-mono-num text-[11px] tracking-wider text-[#9BA490]">
                {pct}%
              </span>
            </div>
          </div>
        )}

        {(isEvaluating || isCompleted) && (
          <div className="pointer-events-none absolute left-3 top-2.5 flex items-center gap-1.5 text-[10px] text-[#A8ADA1]">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isEvaluating
                  ? "animate-pulse bg-[#7FA8A3]"
                  : "bg-[#A5CFC9]"
              }`}
            />
          </div>
        )}
      </div>
    </MentorWebGLErrorBoundary>
  );
}
