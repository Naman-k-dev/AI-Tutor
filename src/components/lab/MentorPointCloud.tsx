"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { RotateCcw } from "lucide-react";
import * as THREE from "three";
import type { GraphicsQualityPreference } from "@/lib/preferences";
import { generateSculptedMaleBustPoints } from "@/lib/three/male-bust-sampler";

export type MentorInteractionState =
  | "idle"
  | "listening"
  | "processing"
  | "speaking"
  | "responding"
  | "completed"
  | "provider_unavailable";

interface MentorPointCloudProps {
  reducedMotion: boolean;
  mentorState: MentorInteractionState;
  micLevel: number | null;
  theme: "light" | "dark";
  graphicsQuality: GraphicsQualityPreference;
  onParticleCountChange?: (count: number) => void;
}

class MentorWebGLErrorBoundary extends React.Component<
  { fallback: React.ReactNode; children: React.ReactNode; resetKey: number },
  { hasError: boolean }
> {
  constructor(props: {
    fallback: React.ReactNode;
    children: React.ReactNode;
    resetKey: number;
  }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidUpdate(prevProps: { resetKey: number }) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false });
    }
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

export function resolveParticleCount(
  quality: GraphicsQualityPreference
): number {
  if (quality === "2d") return 0;
  if (quality === "high") return 66000;
  if (quality === "balanced") return 36000;
  if (quality === "low") return 14000;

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
  uniform float uProcessing;
  uniform float uListening;
  uniform float uSpeaking;
  uniform float uResponding;
  uniform float uMicLevel;
  uniform float uPixelRatio;
  uniform float uIsLight;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vShade;
  varying float vIsVisor;
  varying float vIsLight;

  void main() {
    float delay = aRandom * 0.28;
    float localT = clamp((uAssemble - delay) / (1.0 - delay), 0.0, 1.0);
    float ease = 1.0 - pow(1.0 - localT, 3.0);

    vec3 pos = mix(aRingPos, position, ease);

    float breathAmp = 0.0055 + uListening * (0.003 + uMicLevel * 0.009);
    float breath = sin(uTime * (1.05 + uSpeaking * 1.4) + pos.y * 1.4) * breathAmp * ease;
    pos.y += breath;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    vec3 viewNormal = normalize(normalMatrix * aNormal);
    vec3 viewDir = normalize(-mvPosition.xyz);

    float lightOrbit = uProcessing * sin(uTime * 1.8) * 0.65;
    vec3 keyDir = normalize(vec3(-0.45 + uPointer.x * 0.55 + lightOrbit, 0.55 + uPointer.y * 0.35, 0.8));
    float diffuse = max(0.0, dot(viewNormal, keyDir));

    float facing = max(0.0, dot(viewNormal, viewDir));
    float rim = pow(1.0 - facing, 2.5) * 0.56;

    vec2 screenPos = pos.xy * 0.8;
    float ptrDist = length(screenPos - uPointer * vec2(0.85, 0.7));
    float cursorGlow = exp(-ptrDist * 1.65) * 0.36;

    float sweepCoord = pos.x * 0.55 + pos.y * 0.85;
    float sweepBand = smoothstep(0.28, 0.0, abs(sweepCoord - uSweep))
      * step(-1.7, uSweep) * step(uSweep, 1.7);

    float isVisorLens = step(3.5, aPart);
    float glintCycle = mod(uTime * 0.45, 5.0);
    float visorSweep = smoothstep(0.14, 0.0, abs((pos.x + 0.45) - glintCycle * 0.35)) * isVisorLens * 0.55;

    float isVisor = step(2.5, aPart);
    float stateVisorPulse =
      isVisor * (
        uProcessing * (0.16 + 0.16 * sin(uTime * 3.6)) +
        uListening * (0.14 + uMicLevel * 0.32) +
        uSpeaking * (0.14 + 0.14 * sin(uTime * 6.0)) +
        uResponding * 0.25
      );

    float frontVisibility = smoothstep(-0.25, 0.35, facing);

    vColor = aColor;
    vIsVisor = isVisor;
    vIsLight = uIsLight;
    vShade = clamp(0.26 + diffuse * 0.70 + rim + cursorGlow + sweepBand * 0.55 + visorSweep + stateVisorPulse + isVisor * 0.16, 0.18, 1.2);
    vAlpha = mix(0.35, 0.90, ease) * mix(0.24, 1.0, frontVisibility);

    float baseScale = mix(5.8, 5.1, step(0.5, uPixelRatio - 1.2));
    float sizeBoost = 1.0 + sweepBand * 0.22 + visorSweep * 0.25 + uSpeaking * isVisor * 0.12;
    gl_PointSize = (aSize * sizeBoost * baseScale * uPixelRatio) / max(1.0, -mvPosition.z);
  }
`;

const FRAGMENT_SHADER = `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vShade;
  varying float vIsVisor;
  varying float vIsLight;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float dist2 = dot(uv, uv);
    if (dist2 > 0.25) discard;

    float gauss = exp(-dist2 * 14.0);

    vec3 darkLit = vColor * vShade;
    vec3 creamHighlight = vec3(0.94, 0.90, 0.78);
    darkLit = mix(darkLit, creamHighlight, clamp((vShade - 0.82) * 0.65, 0.0, 0.58));

    vec3 graphiteBase = vec3(0.14, 0.19, 0.14);
    vec3 oliveHighlight = vec3(0.32, 0.42, 0.31);
    vec3 tealVisor = vec3(0.19, 0.38, 0.36);
    vec3 lightBody = mix(graphiteBase, oliveHighlight, clamp(vShade * 0.82, 0.0, 1.0));
    vec3 lightLit = mix(lightBody, tealVisor, vIsVisor * 0.88);

    vec3 finalColor = mix(darkLit, lightLit, vIsLight);
    float alpha = gauss * vAlpha;
    if (alpha < 0.025) discard;

    gl_FragColor = vec4(finalColor, alpha);
  }
`;

function DustParticles({
  count,
  reducedMotion,
  isPaused,
  isLight,
}: {
  count: number;
  reducedMotion: boolean;
  isPaused: boolean;
  isLight: boolean;
}) {
  const ref = useRef<THREE.Points>(null);
  const geomRef = useRef<THREE.BufferGeometry>(null);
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

  useEffect(() => {
    const g = geomRef.current;
    return () => {
      g?.dispose();
    };
  }, []);

  useFrame((state) => {
    if (!ref.current || reducedMotion || isPaused) return;
    ref.current.rotation.y = state.clock.elapsedTime * 0.018;
  });

  return (
    <points ref={ref}>
      <bufferGeometry ref={geomRef}>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        size={0.016}
        color={isLight ? "#52634B" : "#C9D4B8"}
        transparent
        opacity={isLight ? 0.22 : 0.28}
        sizeAttenuation
        depthWrite={false}
      />
    </points>
  );
}

function MentorBustScene({
  particleCount,
  reducedMotion,
  mentorState,
  micLevel,
  isPaused,
  isLight,
  onAssembleProgress,
}: {
  particleCount: number;
  reducedMotion: boolean;
  mentorState: MentorInteractionState;
  micLevel: number | null;
  isPaused: boolean;
  isLight: boolean;
  onAssembleProgress: (p: number) => void;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const geomRef = useRef<THREE.BufferGeometry>(null);
  const materialRef = useRef<THREE.ShaderMaterial>(null);
  const assembleRef = useRef(reducedMotion ? 1 : 0);
  const sweepRef = useRef(reducedMotion ? 2.4 : -1.9);
  const reportedDoneRef = useRef(reducedMotion);
  const { pointer, gl } = useThree();

  const bust = useMemo(
    () => generateSculptedMaleBustPoints(particleCount),
    [particleCount]
  );

  // Stable uniforms object — updated dynamically in useFrame without recreating ShaderMaterial
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uAssemble: { value: reducedMotion ? 1 : 0 },
      uSweep: { value: reducedMotion ? 2.4 : -1.9 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uProcessing: { value: 0 },
      uListening: { value: 0 },
      uSpeaking: { value: 0 },
      uResponding: { value: 0 },
      uMicLevel: { value: 0 },
      uPixelRatio: { value: Math.min(gl.getPixelRatio(), 2) },
      uIsLight: { value: 0 },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [gl]
  );

  useEffect(() => {
    const g = geomRef.current;
    const m = materialRef.current;
    return () => {
      g?.dispose();
      m?.dispose();
    };
  }, []);

  useFrame((state, delta) => {
    if (!materialRef.current || !groupRef.current || isPaused) return;

    const clampedDelta = Math.min(delta, 0.05);
    const u = materialRef.current.uniforms;
    u.uTime!.value = state.clock.elapsedTime;
    u.uIsLight!.value = isLight ? 1.0 : 0.0;
    u.uProcessing!.value = mentorState === "processing" ? 1.0 : 0.0;
    u.uListening!.value = mentorState === "listening" ? 1.0 : 0.0;
    u.uSpeaking!.value = mentorState === "speaking" ? 1.0 : 0.0;
    u.uResponding!.value = mentorState === "responding" ? 1.0 : 0.0;
    u.uMicLevel!.value = micLevel ?? 0.25;

    if (reducedMotion) {
      assembleRef.current = 1;
      u.uAssemble!.value = 1;
      if (!reportedDoneRef.current) {
        reportedDoneRef.current = true;
        onAssembleProgress(1);
      }
    } else if (assembleRef.current < 1) {
      assembleRef.current = Math.min(
        1,
        assembleRef.current + clampedDelta / 2.6
      );
      u.uAssemble!.value = assembleRef.current;
      onAssembleProgress(assembleRef.current);
    } else if (!reportedDoneRef.current) {
      reportedDoneRef.current = true;
      onAssembleProgress(1);
    }

    if (assembleRef.current >= 0.96 && sweepRef.current < 2.1 && !reducedMotion) {
      sweepRef.current += clampedDelta * 1.9;
      u.uSweep!.value = sweepRef.current;
    }

    const targetX = reducedMotion ? 0 : pointer.x;
    const targetY = reducedMotion ? 0 : pointer.y;

    const uPtr = u.uPointer!.value as THREE.Vector2;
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
        isLight={isLight}
      />
      <group ref={groupRef} position={[0, 0.28, 0]}>
        <points>
          <bufferGeometry ref={geomRef}>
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

const FALLBACK_STIPPLE_DOTS: Array<{
  cx: number;
  cy: number;
  r: number;
  kind: "head" | "hair" | "visor" | "collar";
}> = (() => {
  const dots: Array<{
    cx: number;
    cy: number;
    r: number;
    kind: "head" | "hair" | "visor" | "collar";
  }> = [];
  // Sculpted 2D stipple grid for head, jawline, hair, visor, neck & broad shoulders
  for (let y = 26; y <= 188; y += 5) {
    for (let x = 24; x <= 156; x += 5) {
      const dx = x - 90;
      // Head + jaw
      const headDist = (dx * dx) / (28 * 28) + ((y - 68) * (y - 68)) / (36 * 36);
      const inJaw =
        y > 68 && y <= 104 && Math.abs(dx) <= 27 - ((y - 68) / 36) * 15;
      const inHair =
        y >= 26 &&
        y <= 68 &&
        (dx * dx) / (31 * 31) + ((y - 60) * (y - 60)) / (34 * 34) <= 1 &&
        (y < 52 || Math.abs(dx) > 22);
      const inVisor = y >= 57 && y <= 65 && Math.abs(dx) <= 26;
      const inNeck = y > 100 && y <= 128 && Math.abs(dx) <= 12;
      const inCollar = y > 122 && y <= 136 && Math.abs(dx) <= 19;
      const inShoulders =
        y > 132 &&
        y <= 188 &&
        Math.abs(dx) <= Math.min(66, 19 + (y - 132) * 1.45);

      if (inVisor) {
        dots.push({ cx: x, cy: y, r: 1.65, kind: "visor" });
      } else if (inHair) {
        dots.push({ cx: x, cy: y, r: 1.4, kind: "hair" });
      } else if (headDist <= 1 || inJaw || inNeck) {
        dots.push({ cx: x, cy: y, r: 1.25, kind: "head" });
      } else if (inCollar || inShoulders) {
        dots.push({ cx: x, cy: y, r: 1.25, kind: "collar" });
      }
    }
  }
  return dots;
})();

function MentorFallbackSvg({
  mentorState,
  isUnexpectedFailure,
  canRetry,
  onRetry,
  userSelected2D,
}: {
  mentorState: MentorInteractionState;
  isUnexpectedFailure: boolean;
  canRetry: boolean;
  onRetry: () => void;
  userSelected2D: boolean;
}) {
  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center p-4">
      <svg
        viewBox="0 0 180 200"
        className="h-full max-h-[260px] w-full max-w-[230px]"
        role="img"
        aria-label="Stylized 2D point-cloud mentor silhouette"
      >
        {FALLBACK_STIPPLE_DOTS.map((d, i) => {
          const fill =
            d.kind === "visor"
              ? "var(--mw-secondary)"
              : d.kind === "hair"
                ? "var(--mw-on-surface)"
                : d.kind === "collar"
                  ? "var(--mw-on-surface-muted)"
                  : "var(--mw-on-surface-variant)";
          const opacity =
            d.kind === "visor"
              ? mentorState === "processing" || mentorState === "speaking"
                ? 0.95
                : 0.82
              : d.kind === "collar"
                ? 0.55
                : 0.72;
          return (
            <circle
              key={i}
              cx={d.cx}
              cy={d.cy}
              r={d.r}
              fill={fill}
              opacity={opacity}
            />
          );
        })}
      </svg>

      <div className="mt-1 flex flex-wrap items-center justify-center gap-2 text-center">
        <span className="font-mono-num text-[11px] text-[var(--mw-on-surface-muted)]">
          {userSelected2D
            ? "MIDWAY AI Mentor (2D Mode)"
            : "MIDWAY AI Mentor (2D Fallback Mode)"}
        </span>
        {isUnexpectedFailure && canRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex cursor-pointer items-center gap-1 rounded border border-[var(--mw-outline)] bg-[var(--mw-surface-container)] px-2 py-0.5 text-[11px] font-medium text-[var(--mw-on-surface)] hover:bg-[var(--mw-surface-high)]"
          >
            <RotateCcw className="h-3 w-3" />
            Retry 3D
          </button>
        )}
      </div>
    </div>
  );
}

export function MentorPointCloud({
  reducedMotion,
  mentorState,
  micLevel,
  theme,
  graphicsQuality,
  onParticleCountChange,
}: MentorPointCloudProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [webglOk] = useState<boolean>(() => isWebGLAvailable());
  const [contextLost, setContextLost] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [assembleProgress, setAssembleProgress] = useState<number>(
    reducedMotion ? 1 : 0
  );
  const [isVisible, setIsVisible] = useState(true);
  const [isTabActive, setIsTabActive] = useState(true);

  const userSelected2D = graphicsQuality === "2d";
  const canUseWebGL = webglOk && !userSelected2D && !contextLost;

  const particleCount = useMemo(
    () => (canUseWebGL ? resolveParticleCount(graphicsQuality) : 0),
    [canUseWebGL, graphicsQuality]
  );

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

  const handleRetry3D = () => {
    if (retryCount >= 2) return;
    setRetryCount((c) => c + 1);
    setContextLost(false);
  };

  if (!canUseWebGL || particleCount === 0) {
    return (
      <MentorFallbackSvg
        mentorState={mentorState}
        isUnexpectedFailure={!userSelected2D && (!webglOk || contextLost)}
        canRetry={retryCount < 2 && webglOk}
        onRetry={handleRetry3D}
        userSelected2D={userSelected2D}
      />
    );
  }

  const effectiveProgress = reducedMotion ? 1 : assembleProgress;
  const pct = Math.round(effectiveProgress * 100);
  const isPaused = !isVisible || !isTabActive;
  const isLight = theme === "light";

  return (
    <MentorWebGLErrorBoundary
      resetKey={retryCount}
      fallback={
        <MentorFallbackSvg
          mentorState={mentorState}
          isUnexpectedFailure
          canRetry={retryCount < 2}
          onRetry={handleRetry3D}
          userSelected2D={false}
        />
      }
    >
      <div ref={containerRef} className="relative h-full w-full select-none">
        <Canvas
          key={retryCount}
          dpr={[1, 1.75]}
          camera={{ position: [0, 0.02, 2.85], fov: 36 }}
          gl={{
            antialias: true,
            alpha: true,
            powerPreference: "high-performance",
          }}
          onCreated={({ gl }) => {
            const canvas = gl.domElement;
            const onLost = (e: Event) => {
              e.preventDefault();
              setContextLost(true);
            };
            const onRestored = () => {
              setContextLost(false);
            };
            canvas.addEventListener("webglcontextlost", onLost);
            canvas.addEventListener("webglcontextrestored", onRestored);
          }}
        >
          <MentorBustScene
            particleCount={particleCount}
            reducedMotion={reducedMotion}
            mentorState={mentorState}
            micLevel={micLevel}
            isPaused={isPaused}
            isLight={isLight}
            onAssembleProgress={setAssembleProgress}
          />
        </Canvas>

        {effectiveProgress < 0.99 && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="flex flex-col items-center gap-2">
              <svg className="h-11 w-11 -rotate-90" viewBox="0 0 36 36">
                <circle
                  cx="18"
                  cy="18"
                  r="15"
                  fill="none"
                  stroke="var(--mw-outline-variant)"
                  strokeWidth="1.5"
                />
                <circle
                  cx="18"
                  cy="18"
                  r="15"
                  fill="none"
                  stroke="var(--mw-secondary)"
                  strokeWidth="1.5"
                  strokeDasharray="94.2"
                  strokeDashoffset={94.2 * (1 - effectiveProgress)}
                  strokeLinecap="round"
                />
              </svg>
              <span className="font-mono-num text-[11px] tracking-wider text-[var(--mw-on-surface-muted)]">
                {pct}%
              </span>
            </div>
          </div>
        )}

        {mentorState !== "idle" && (
          <div className="pointer-events-none absolute left-3 top-2.5 flex items-center gap-1.5">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                mentorState === "listening" ||
                mentorState === "processing" ||
                mentorState === "speaking"
                  ? "animate-pulse bg-[var(--mw-secondary)]"
                  : mentorState === "completed"
                    ? "bg-[var(--mw-success)]"
                    : "bg-[var(--mw-on-surface-muted)]"
              }`}
            />
          </div>
        )}
      </div>
    </MentorWebGLErrorBoundary>
  );
}
