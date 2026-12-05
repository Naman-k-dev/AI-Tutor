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
  | "transcript_ready"
  | "thinking"
  | "speaking"
  | "responding"
  | "demonstrating"
  | "completed"
  | "provider_unavailable";

interface MentorPointCloudProps {
  reducedMotion: boolean;
  mentorState: MentorInteractionState;
  micLevel: number | null;
  speechBoundaryTick?: number;
  focusIndex?: number | null;
  theme: "light" | "dark";
  graphicsQuality: GraphicsQualityPreference;
  onParticleCountChange?: (count: number) => void;
}

interface PointerTrackingState {
  targetX: number;
  targetY: number;
  active: boolean;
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
  uniform vec2 uHeadRot;     // (yaw, pitch) in radians for head/hair/ears/visor
  uniform vec2 uTorsoRot;    // (yaw, pitch) in radians for collar/shoulders (~20% follow)
  uniform vec3 uLightPos;    // 3D cursor-projected virtual light in local space
  uniform float uLightStrength;
  uniform float uThinking;
  uniform float uListening;
  uniform float uTranscriptReady;
  uniform float uSpeaking;
  uniform float uSpeechPulse;
  uniform float uResponding;
  uniform float uDemonstrating;
  uniform float uCompleted;
  uniform float uMicLevel;
  uniform float uPixelRatio;
  uniform float uIsLight;
  uniform float uReducedMotion;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vShade;
  varying float vCursorBoost;
  varying float vIsVisor;
  varying float vIsLight;

  vec3 rotateYX(vec3 v, float yaw, float pitch) {
    // Yaw around +Y
    float cy = cos(yaw);
    float sy = sin(yaw);
    vec3 ry = vec3(
      v.x * cy + v.z * sy,
      v.y,
      -v.x * sy + v.z * cy
    );
    // Pitch around +X
    float cx = cos(pitch);
    float sx = sin(pitch);
    return vec3(
      ry.x,
      ry.y * cx - ry.z * sx,
      ry.y * sx + ry.z * cx
    );
  }

  void main() {
    float delay = aRandom * 0.28;
    float localT = clamp((uAssemble - delay) / (1.0 - delay), 0.0, 1.0);
    float ease = 1.0 - pow(1.0 - localT, 3.0);

    vec3 basePos = mix(aRingPos, position, ease);

    // Smooth anatomical blend between torso/shoulders (partId == 2) and head/hair/ears/visor
    float isTorso = step(1.5, aPart) * step(aPart, 2.5);
    float neckBlend = smoothstep(-0.66, -0.24, position.y);
    float headWeight = (1.0 - isTorso) * neckBlend;

    float yaw = mix(uTorsoRot.x, uHeadRot.x, headWeight);
    float pitch = mix(uTorsoRot.y, uHeadRot.y, headWeight);
    vec3 pivot = mix(vec3(0.0, -0.95, 0.0), vec3(0.0, -0.34, -0.02), headWeight);

    vec3 pos = rotateYX(basePos - pivot, yaw, pitch) + pivot;
    vec3 articulatedNormal = normalize(rotateYX(aNormal, yaw, pitch));

    // Gentle resting breath + speaking cadence + audio/listening pulse (static under reduced motion)
    float activeMotion = 1.0 - uReducedMotion;
    float breathAmp = (0.0055 + uListening * (0.003 + uMicLevel * 0.011)) * activeMotion;
    float breath = sin(uTime * (1.05 + uSpeaking * 1.45) + pos.y * 1.4) * breathAmp * ease;
    pos.y += breath;
    pos.z += uSpeaking * activeMotion * (1.0 - isTorso) * sin(uTime * 5.2 + pos.y * 2.0) * (0.004 + uSpeechPulse * 0.004);
    pos.y += uDemonstrating * activeMotion * isTorso * sin(uTime * 2.2 + pos.x * 3.0) * 0.004;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    vec3 viewNormal = normalize(normalMatrix * articulatedNormal);
    vec3 viewDir = normalize(-mvPosition.xyz);

    // Ambient key direction + controlled orbit during AI thinking & subtle demonstration focus
    float lightOrbit = (uThinking * sin(uTime * 2.1) * 0.72 + uDemonstrating * 0.25 * sin(uTime * 1.4)) * activeMotion;
    vec3 keyDir = normalize(vec3(-0.35 + uHeadRot.x * 0.4 + lightOrbit, 0.55 - uHeadRot.y * 0.3, 0.78));
    float keyDiffuse = max(0.0, dot(viewNormal, keyDir));

    // Interactive 3D projected virtual cursor light in local space
    vec3 toLight = uLightPos - pos;
    float lightDist = length(toLight);
    vec3 lightDir = toLight / max(0.001, lightDist);
    float cursorDiffuse = max(0.0, dot(articulatedNormal, lightDir));
    float cursorAtten = 1.0 / (1.0 + lightDist * lightDist * 1.05);
    float cursorSpot = (cursorDiffuse * 0.78 + 0.24) * cursorAtten * uLightStrength;

    float facing = max(0.0, dot(viewNormal, viewDir));
    float rim = pow(1.0 - facing, 2.35) * (0.48 + cursorSpot * 0.32);

    float sweepCoord = pos.x * 0.55 + pos.y * 0.85;
    float sweepBand = smoothstep(0.28, 0.0, abs(sweepCoord - uSweep))
      * step(-1.7, uSweep) * step(uSweep, 1.7);

    float isVisorLens = step(3.5, aPart);
    float glintCycle = mod(uTime * 0.45, 5.0);
    float visorSweep = smoothstep(0.14, 0.0, abs((pos.x + 0.45) - glintCycle * 0.35))
      * isVisorLens * 0.55 * (1.0 - uReducedMotion);

    float isVisor = step(2.5, aPart);
    float stateVisorPulse =
      isVisor * (
        uThinking * (0.16 + 0.16 * sin(uTime * 3.6)) +
        uListening * (0.14 + uMicLevel * 0.34) +
        uTranscriptReady * 0.12 +
        uSpeaking * (0.14 + uSpeechPulse * 0.22 + 0.10 * sin(uTime * 6.0)) +
        uDemonstrating * (0.14 + 0.12 * sin(uTime * 2.5)) +
        uResponding * 0.24 +
        uCompleted * 0.14
      );

    float frontVisibility = smoothstep(-0.30, 0.32, facing);

    vColor = aColor;
    vIsVisor = isVisor;
    vIsLight = uIsLight;
    vCursorBoost = clamp(cursorSpot, 0.0, 0.85);
    vShade = clamp(
      0.24 + keyDiffuse * 0.56 + rim + cursorSpot * 0.72 + sweepBand * 0.55 + visorSweep + stateVisorPulse + isVisor * 0.15,
      0.16,
      1.24
    );
    vAlpha = mix(0.35, 0.92, ease) * mix(0.26, 1.0, frontVisibility);

    float baseScale = mix(5.8, 5.1, step(0.5, uPixelRatio - 1.2));
    float sizeBoost = 1.0 + vCursorBoost * 0.14 + sweepBand * 0.22 + visorSweep * 0.22 + uSpeaking * isVisor * 0.12;
    gl_PointSize = (aSize * sizeBoost * baseScale * uPixelRatio) / max(1.0, -mvPosition.z);
  }
`;

const FRAGMENT_SHADER = `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vShade;
  varying float vCursorBoost;
  varying float vIsVisor;
  varying float vIsLight;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float dist2 = dot(uv, uv);
    if (dist2 > 0.25) discard;

    float gauss = exp(-dist2 * 14.0);

    // Dark studio shading: sage/bone with restrained cream highlights near cursor light
    vec3 darkLit = vColor * vShade;
    vec3 creamHighlight = vec3(0.95, 0.91, 0.79);
    darkLit = mix(darkLit, creamHighlight, clamp((vShade - 0.80) * 0.58 + vCursorBoost * 0.22, 0.0, 0.60));

    // Warm-paper light shading: crisp charcoal-forest base brightening cleanly to warm olive/teal under cursor
    vec3 graphiteBase = vec3(0.11, 0.16, 0.11);
    vec3 oliveHighlight = vec3(0.36, 0.50, 0.35);
    vec3 warmEdgeHighlight = vec3(0.48, 0.62, 0.46);
    vec3 tealVisor = vec3(0.16, 0.42, 0.40);
    vec3 lightBody = mix(graphiteBase, oliveHighlight, clamp(vShade * 0.72, 0.0, 1.0));
    lightBody = mix(lightBody, warmEdgeHighlight, clamp(vCursorBoost * 0.55, 0.0, 0.65));
    vec3 lightLit = mix(lightBody, tealVisor, vIsVisor * (0.78 + vCursorBoost * 0.2));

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

const MAX_HEAD_YAW_RAD = (30 * Math.PI) / 180; // ±30 degrees
const MAX_HEAD_PITCH_RAD = (15 * Math.PI) / 180; // ±15 degrees
const SHOULDER_FOLLOW_RATIO = 0.2; // 20% of head rotation
const POINTER_FOLLOW_RATE = 6.5;
const POINTER_RETURN_RATE = 2.5;

function MentorBustScene({
  particleCount,
  reducedMotion,
  mentorState,
  micLevel,
  speechBoundaryTick,
  focusIndex,
  isPaused,
  isLight,
  pointerRef,
  onAssembleProgressDom,
  onAssembleDone,
}: {
  particleCount: number;
  reducedMotion: boolean;
  mentorState: MentorInteractionState;
  micLevel: number | null;
  speechBoundaryTick: number;
  focusIndex: number | null;
  isPaused: boolean;
  isLight: boolean;
  pointerRef: React.RefObject<PointerTrackingState>;
  onAssembleProgressDom: (progress: number) => void;
  onAssembleDone: () => void;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const geomRef = useRef<THREE.BufferGeometry>(null);
  const materialRef = useRef<THREE.ShaderMaterial>(null);
  const assembleRef = useRef(reducedMotion ? 1 : 0);
  const sweepRef = useRef(reducedMotion ? 2.4 : -1.9);
  const reportedDoneRef = useRef(reducedMotion);
  const smoothPtrRef = useRef({ x: 0, y: 0 });
  const lightStrengthRef = useRef(0.35);
  const speechPulseRef = useRef(0);
  const lastBoundaryTickRef = useRef(speechBoundaryTick);

  // Reusable math objects (zero allocations per frame)
  const raycasterRef = useRef(new THREE.Raycaster());
  const lightPlaneRef = useRef(new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.68));
  const ndcVecRef = useRef(new THREE.Vector2(0, 0));
  const hitVecRef = useRef(new THREE.Vector3(0, 0.3, 0.68));

  const { gl } = useThree();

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
      uHeadRot: { value: new THREE.Vector2(0, 0) },
      uTorsoRot: { value: new THREE.Vector2(0, 0) },
      uLightPos: { value: new THREE.Vector3(0, 0.15, 0.68) },
      uLightStrength: { value: 0.4 },
      uThinking: { value: 0 },
      uListening: { value: 0 },
      uTranscriptReady: { value: 0 },
      uSpeaking: { value: 0 },
      uSpeechPulse: { value: 0 },
      uResponding: { value: 0 },
      uDemonstrating: { value: 0 },
      uCompleted: { value: 0 },
      uMicLevel: { value: 0 },
      uPixelRatio: { value: Math.min(gl.getPixelRatio(), 2) },
      uIsLight: { value: 0 },
      uReducedMotion: { value: reducedMotion ? 1 : 0 },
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
    u.uReducedMotion!.value = reducedMotion ? 1.0 : 0.0;

    // Smoothly transition application-state shader weights (zero abrupt snaps)
    const stateRate = 1 - Math.exp(-5.0 * clampedDelta);
    const lerpUniform = (name: string, target: number) => {
      const cur = u[name]!.value as number;
      u[name]!.value = cur + (target - cur) * stateRate;
    };
    lerpUniform("uThinking", mentorState === "thinking" ? 1.0 : 0.0);
    lerpUniform("uListening", mentorState === "listening" ? 1.0 : 0.0);
    lerpUniform(
      "uTranscriptReady",
      mentorState === "transcript_ready" ? 1.0 : 0.0
    );
    lerpUniform("uSpeaking", mentorState === "speaking" ? 1.0 : 0.0);
    lerpUniform("uResponding", mentorState === "responding" ? 1.0 : 0.0);
    lerpUniform("uDemonstrating", mentorState === "demonstrating" ? 1.0 : 0.0);
    lerpUniform("uCompleted", mentorState === "completed" ? 1.0 : 0.0);
    lerpUniform("uMicLevel", micLevel ?? 0.25);

    // Speech boundary pulse decay driven by actual SpeechSynthesis events
    if (speechBoundaryTick !== lastBoundaryTickRef.current) {
      lastBoundaryTickRef.current = speechBoundaryTick;
      speechPulseRef.current = 1.0;
    } else {
      speechPulseRef.current *= Math.exp(-8.5 * clampedDelta);
    }
    u.uSpeechPulse!.value = reducedMotion ? 0 : speechPulseRef.current;

    if (reducedMotion) {
      assembleRef.current = 1;
      u.uAssemble!.value = 1;
      if (!reportedDoneRef.current) {
        reportedDoneRef.current = true;
        onAssembleProgressDom(1);
        onAssembleDone();
      }
    } else if (assembleRef.current < 1) {
      assembleRef.current = Math.min(
        1,
        assembleRef.current + clampedDelta / 2.2
      );
      u.uAssemble!.value = assembleRef.current;
      onAssembleProgressDom(assembleRef.current);
      if (assembleRef.current >= 0.995 && !reportedDoneRef.current) {
        reportedDoneRef.current = true;
        onAssembleDone();
      }
    } else if (!reportedDoneRef.current) {
      reportedDoneRef.current = true;
      onAssembleProgressDom(1);
      onAssembleDone();
    }

    if (assembleRef.current >= 0.96 && sweepRef.current < 2.1 && !reducedMotion) {
      sweepRef.current += clampedDelta * 1.9;
      u.uSweep!.value = sweepRef.current;
    }

    const ptr = pointerRef.current;
    const isActive = Boolean(ptr?.active) && !reducedMotion;
    const targetX = isActive ? ptr.targetX : 0;
    const targetY = isActive ? ptr.targetY : 0;
    const smoothRate = isActive ? POINTER_FOLLOW_RATE : POINTER_RETURN_RATE;
    const alpha = 1 - Math.exp(-smoothRate * clampedDelta);

    smoothPtrRef.current.x += (targetX - smoothPtrRef.current.x) * alpha;
    smoothPtrRef.current.y += (targetY - smoothPtrRef.current.y) * alpha;

    const sx = smoothPtrRef.current.x;
    const sy = smoothPtrRef.current.y;

    // Head yaw (±30 deg) & pitch (±15 deg) + subtle idle drift + shoulder follow (~20%)
    const idleYaw = reducedMotion
      ? 0
      : Math.sin(state.clock.elapsedTime * 0.45) * 0.025 * (1 - Math.min(1, Math.hypot(sx, sy)));
    const idlePitch = reducedMotion
      ? 0
      : Math.cos(state.clock.elapsedTime * 0.35) * 0.012;

    // Posture biases driven strictly by real application states & array focus
    const demoFocusYaw =
      !reducedMotion && mentorState === "demonstrating" && focusIndex !== null
        ? ((focusIndex - 4) / 4) * 0.28
        : 0;
    const stateYawBias =
      !reducedMotion && mentorState === "speaking"
        ? Math.sin(state.clock.elapsedTime * 2.0) * 0.045
        : demoFocusYaw;
    const statePitchBias =
      !reducedMotion && mentorState === "thinking"
        ? -0.06
        : !reducedMotion && mentorState === "speaking"
          ? 0.035 * Math.sin(state.clock.elapsedTime * 5.2) +
            speechPulseRef.current * 0.045
          : !reducedMotion && mentorState === "demonstrating"
            ? 0.075
            : !reducedMotion && mentorState === "listening"
              ? 0.03
              : 0;

    const headYaw = reducedMotion
      ? 0
      : sx * MAX_HEAD_YAW_RAD + idleYaw + stateYawBias;
    const headPitch = reducedMotion
      ? 0
      : -sy * MAX_HEAD_PITCH_RAD + idlePitch + statePitchBias;

    const headVec = u.uHeadRot!.value as THREE.Vector2;
    headVec.set(headYaw, headPitch);

    const torsoVec = u.uTorsoRot!.value as THREE.Vector2;
    torsoVec.set(
      headYaw * SHOULDER_FOLLOW_RATIO,
      headPitch * SHOULDER_FOLLOW_RATIO
    );

    // Project smoothed pointer through Three.js camera onto front 3D illumination plane
    const ndc = ndcVecRef.current;
    ndc.set(sx * 1.25, sy * 1.15);
    const raycaster = raycasterRef.current;
    raycaster.setFromCamera(ndc, state.camera);
    const hit = raycaster.ray.intersectPlane(
      lightPlaneRef.current,
      hitVecRef.current
    );
    const lightUniform = u.uLightPos!.value as THREE.Vector3;
    if (hit) {
      // Shift world intersection into group local coordinates (group y = +0.28)
      lightUniform.set(
        THREE.MathUtils.clamp(hit.x, -1.35, 1.35),
        THREE.MathUtils.clamp(hit.y - 0.28, -1.1, 0.9),
        0.68
      );
    } else {
      lightUniform.set(sx * 0.9, sy * 0.65 + 0.05, 0.68);
    }

    const targetStrength = isActive ? 1.05 : 0.42;
    lightStrengthRef.current += (targetStrength - lightStrengthRef.current) * alpha;
    u.uLightStrength!.value = lightStrengthRef.current;

    // Restrained perspective shift on the scene group (zero React state; disabled under reduced motion)
    if (!reducedMotion) {
      const targetPosX = -sx * 0.045;
      const targetPosY = 0.28 - sy * 0.025;
      groupRef.current.position.x +=
        (targetPosX - groupRef.current.position.x) * alpha;
      groupRef.current.position.y +=
        (targetPosY - groupRef.current.position.y) * alpha;
    } else {
      groupRef.current.position.set(0, 0.28, 0);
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
  for (let y = 26; y <= 188; y += 5) {
    for (let x = 24; x <= 156; x += 5) {
      const dx = x - 90;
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
              ? mentorState === "thinking" ||
                mentorState === "speaking" ||
                mentorState === "demonstrating"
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
  speechBoundaryTick = 0,
  focusIndex = null,
  theme,
  graphicsQuality,
  onParticleCountChange,
}: MentorPointCloudProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasElRef = useRef<HTMLCanvasElement | null>(null);
  const ringCircleRef = useRef<SVGCircleElement | null>(null);
  const pctTextRef = useRef<HTMLSpanElement | null>(null);
  const touchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [webglOk] = useState<boolean>(() => isWebGLAvailable());
  const [contextLost, setContextLost] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [assembleDone, setAssembleDone] = useState<boolean>(reducedMotion);
  const [isVisible, setIsVisible] = useState(true);
  const [isTabActive, setIsTabActive] = useState(true);

  const pointerRef = useRef<PointerTrackingState>({
    targetX: 0,
    targetY: 0,
    active: false,
  });

  const userSelected2D = graphicsQuality === "2d";
  const canUseWebGL = webglOk && !userSelected2D && !contextLost;

  const particleCount = useMemo(
    () => (canUseWebGL ? resolveParticleCount(graphicsQuality) : 0),
    [canUseWebGL, graphicsQuality]
  );

  useEffect(() => {
    onParticleCountChange?.(particleCount);
  }, [particleCount, onParticleCountChange]);

  // Workspace-wide pointer + touch tracking (no React state updates per move; passive listeners preserve mobile scroll)
  useEffect(() => {
    if (typeof window === "undefined") return;

    const updateNormalizedPointer = (clientX: number, clientY: number) => {
      const container = containerRef.current;
      const vw = Math.max(window.innerWidth, 1);
      const vh = Math.max(window.innerHeight, 1);

      let cx = vw * 0.21;
      let cy = vh * 0.5;
      if (container) {
        const rect = container.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          cx = rect.left + rect.width * 0.5;
          cy = rect.top + rect.height * 0.42;
        }
      }

      // Asymmetric normalization across the full viewport relative to mentor's screen center
      const rawX =
        clientX >= cx
          ? (clientX - cx) / Math.max(160, vw - cx)
          : -(cx - clientX) / Math.max(120, cx);
      const rawY =
        clientY <= cy
          ? (cy - clientY) / Math.max(120, cy)
          : -(clientY - cy) / Math.max(160, vh - cy);

      pointerRef.current.targetX = Math.max(-1, Math.min(1, rawX));
      pointerRef.current.targetY = Math.max(-1, Math.min(1, rawY));
      pointerRef.current.active = true;
    };

    const resetPointerToNeutral = () => {
      pointerRef.current.targetX = 0;
      pointerRef.current.targetY = 0;
      pointerRef.current.active = false;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      updateNormalizedPointer(e.clientX, e.clientY);
    };

    const onMouseMove = (e: MouseEvent) => {
      updateNormalizedPointer(e.clientX, e.clientY);
    };

    const onMouseLeaveDoc = (e: MouseEvent) => {
      if (!e.relatedTarget) {
        resetPointerToNeutral();
      }
    };

    const onTouchStartOrMove = (e: TouchEvent) => {
      const touch = e.touches[0];
      if (!touch) return;
      if (touchTimerRef.current) {
        clearTimeout(touchTimerRef.current);
        touchTimerRef.current = null;
      }
      updateNormalizedPointer(touch.clientX, touch.clientY);
    };

    const onTouchEnd = () => {
      if (touchTimerRef.current) clearTimeout(touchTimerRef.current);
      touchTimerRef.current = setTimeout(() => {
        resetPointerToNeutral();
      }, 900);
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("mousemove", onMouseMove, { passive: true });
    document.documentElement.addEventListener("mouseleave", onMouseLeaveDoc, {
      passive: true,
    });
    window.addEventListener("blur", resetPointerToNeutral);
    window.addEventListener("touchstart", onTouchStartOrMove, { passive: true });
    window.addEventListener("touchmove", onTouchStartOrMove, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    window.addEventListener("touchcancel", onTouchEnd, { passive: true });

    return () => {
      if (touchTimerRef.current) clearTimeout(touchTimerRef.current);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("mousemove", onMouseMove);
      document.documentElement.removeEventListener(
        "mouseleave",
        onMouseLeaveDoc
      );
      window.removeEventListener("blur", resetPointerToNeutral);
      window.removeEventListener("touchstart", onTouchStartOrMove);
      window.removeEventListener("touchmove", onTouchStartOrMove);
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("touchcancel", onTouchEnd);
    };
  }, []);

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

  // Clean up WebGL context listeners on unmount
  useEffect(() => {
    return () => {
      const canvas = canvasElRef.current;
      if (canvas) {
        canvasElRef.current = null;
      }
    };
  }, []);

  const handleAssembleProgressDom = (p: number) => {
    if (ringCircleRef.current) {
      ringCircleRef.current.style.strokeDashoffset = String(94.2 * (1 - p));
    }
    if (pctTextRef.current) {
      pctTextRef.current.textContent = `${Math.round(p * 100)}%`;
    }
  };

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

  const showLoader = !reducedMotion && !assembleDone;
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
      <div
        ref={containerRef}
        className="relative h-full w-full touch-pan-y select-none"
      >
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
            canvasElRef.current = canvas;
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
            speechBoundaryTick={speechBoundaryTick}
            focusIndex={focusIndex}
            isPaused={isPaused}
            isLight={isLight}
            pointerRef={pointerRef}
            onAssembleProgressDom={handleAssembleProgressDom}
            onAssembleDone={() => setAssembleDone(true)}
          />
        </Canvas>

        {showLoader && (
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
                  ref={ringCircleRef}
                  cx="18"
                  cy="18"
                  r="15"
                  fill="none"
                  stroke="var(--mw-secondary)"
                  strokeWidth="1.5"
                  strokeDasharray="94.2"
                  strokeDashoffset="94.2"
                  strokeLinecap="round"
                />
              </svg>
              <span
                ref={pctTextRef}
                className="font-mono-num text-[11px] tracking-wider text-[var(--mw-on-surface-muted)]"
              >
                0%
              </span>
            </div>
          </div>
        )}

        {mentorState !== "idle" && (
          <div className="pointer-events-none absolute left-3 top-2.5 flex items-center gap-1.5">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                mentorState === "listening" ||
                mentorState === "thinking" ||
                mentorState === "speaking" ||
                mentorState === "demonstrating"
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
