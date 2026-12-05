"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { RotateCcw } from "lucide-react";
import * as THREE from "three";
import type { MentorInteractionState } from "@/components/lab/MentorPointCloud";
import type {
  AtlasAccentPreference,
  AtlasMotionPreference,
  GraphicsQualityPreference,
} from "@/lib/preferences";

interface AtlasRobot3DProps {
  reducedMotion: boolean;
  mentorState: MentorInteractionState;
  micLevel: number | null;
  speechBoundaryTick?: number;
  focusIndex?: number | null;
  theme: "light" | "dark";
  graphicsQuality: GraphicsQualityPreference;
  accent: AtlasAccentPreference;
  motionIntensity: AtlasMotionPreference;
}

interface PointerTrackingState {
  targetX: number;
  targetY: number;
  active: boolean;
}

const ACCENT_HEX: Record<
  AtlasAccentPreference,
  { main: string; glow: string; soft: string }
> = {
  sage: { main: "#6ee7b7", glow: "#34d399", soft: "#a7f3d0" },
  amber: { main: "#fbbf24", glow: "#f59e0b", soft: "#fde68a" },
  ice_blue: { main: "#60a5fa", glow: "#38bdf8", soft: "#bae6fd" },
  neutral_white: { main: "#e2e8f0", glow: "#f8fafc", soft: "#ffffff" },
};

class AtlasWebGLErrorBoundary extends React.Component<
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

function AtlasFallback2D({
  mentorState,
  accent,
  userSelected2D,
  isUnexpectedFailure,
  canRetry,
  onRetry,
}: {
  mentorState: MentorInteractionState;
  accent: AtlasAccentPreference;
  userSelected2D: boolean;
  isUnexpectedFailure: boolean;
  canRetry: boolean;
  onRetry: () => void;
}) {
  const palette = ACCENT_HEX[accent];
  const isActive =
    mentorState === "listening" ||
    mentorState === "thinking" ||
    mentorState === "speaking" ||
    mentorState === "demonstrating";

  return (
    <div
      data-testid="atlas-2d-fallback"
      className="flex h-full w-full flex-col items-center justify-center gap-2 px-4 py-4"
    >
      <div className="relative flex h-44 w-44 items-center justify-center">
        <svg
          viewBox="0 0 220 240"
          className="h-full w-full"
          aria-label="ATLAS Robot Mentor 2D representation"
        >
          {/* Ear pods */}
          <rect
            x="44"
            y="58"
            width="12"
            height="34"
            rx="6"
            fill="currentColor"
            className="text-slate-500"
          />
          <rect
            x="164"
            y="58"
            width="12"
            height="34"
            rx="6"
            fill="currentColor"
            className="text-slate-500"
          />
          {/* Sculpted head shell */}
          <rect
            x="56"
            y="30"
            width="108"
            height="86"
            rx="34"
            fill="currentColor"
            className="text-slate-300 dark:text-slate-200"
          />
          {/* Obsidian faceplate */}
          <rect
            x="68"
            y="45"
            width="84"
            height="56"
            rx="22"
            fill="#0f172a"
            stroke={palette.glow}
            strokeOpacity="0.45"
            strokeWidth="1.5"
          />
          {/* Dual expressive eyes */}
          <ellipse
            cx="93"
            cy="68"
            rx="9"
            ry={mentorState === "completed" ? 6 : 8}
            fill={palette.main}
          />
          <ellipse
            cx="127"
            cy="68"
            rx="9"
            ry={mentorState === "completed" ? 6 : 8}
            fill={palette.main}
          />
          {/* Mouth equalizer */}
          <rect x="94" y="84" width="4" height="5" rx="2" fill={palette.soft} opacity="0.8" />
          <rect x="101" y="83" width="4" height={isActive ? "7" : "5"} rx="2" fill={palette.soft} />
          <rect x="108" y="82" width="4" height={isActive ? "9" : "5"} rx="2" fill={palette.main} />
          <rect x="115" y="83" width="4" height={isActive ? "7" : "5"} rx="2" fill={palette.soft} />
          <rect x="122" y="84" width="4" height="5" rx="2" fill={palette.soft} opacity="0.8" />
          {/* Neck */}
          <rect x="96" y="114" width="28" height="14" rx="5" fill="#64748b" />
          {/* Torso */}
          <path
            d="M54 138 C54 128 166 128 166 138 L158 214 C156 224 64 224 62 214 Z"
            fill="currentColor"
            className="text-slate-300 dark:text-slate-200"
          />
          {/* Chest reactor core */}
          <circle
            cx="110"
            cy="172"
            r="17"
            fill="#0f172a"
            stroke={palette.main}
            strokeWidth="2.5"
          />
          <circle cx="110" cy="172" r="8" fill={palette.glow} opacity="0.9" />
          {/* Articulated shoulder & arm outlines */}
          <rect
            x="28"
            y="140"
            width="20"
            height="64"
            rx="10"
            fill="currentColor"
            className="text-slate-400"
          />
          <rect
            x="172"
            y="140"
            width="20"
            height="64"
            rx="10"
            fill="currentColor"
            className="text-slate-400"
          />
        </svg>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2 text-center">
        <span className="font-mono-num text-[11px] text-[var(--mw-on-surface-muted)]">
          {userSelected2D ? "ATLAS Robot (2D Mode)" : "ATLAS Robot (2D Fallback)"}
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

interface AtlasRigSceneProps {
  reducedMotion: boolean;
  mentorState: MentorInteractionState;
  micLevel: number | null;
  speechBoundaryTick: number;
  focusIndex: number | null;
  isPaused: boolean;
  isLight: boolean;
  accent: AtlasAccentPreference;
  motionIntensity: AtlasMotionPreference;
  pointerRef: React.RefObject<PointerTrackingState>;
  dragYawRef: React.RefObject<number>;
}

const POINTER_FOLLOW_RATE = 13.5;
const POINTER_RETURN_RATE = 3.2;

function lerpVal(cur: number, target: number, alpha: number): number {
  return cur + (target - cur) * alpha;
}

function AtlasRigScene({
  reducedMotion,
  mentorState,
  micLevel,
  speechBoundaryTick,
  focusIndex,
  isPaused,
  isLight,
  accent,
  motionIntensity,
  pointerRef,
  dragYawRef,
}: AtlasRigSceneProps) {
  const rootRef = useRef<THREE.Group>(null);
  const torsoRef = useRef<THREE.Group>(null);
  const chestRingRef = useRef<THREE.Mesh>(null);
  const chestCoreRef = useRef<THREE.Mesh>(null);
  const neckRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const leftEyeRef = useRef<THREE.Mesh>(null);
  const rightEyeRef = useRef<THREE.Mesh>(null);
  const mouthBarRefs = useRef<(THREE.Mesh | null)[]>([]);
  const leftShoulderRef = useRef<THREE.Group>(null);
  const leftElbowRef = useRef<THREE.Group>(null);
  const rightShoulderRef = useRef<THREE.Group>(null);
  const rightElbowRef = useRef<THREE.Group>(null);
  const rightPointerBeamRef = useRef<THREE.Mesh>(null);

  const smoothPtrRef = useRef({ x: 0, y: 0 });
  const smoothDragYawRef = useRef(0);
  const speechPulseRef = useRef(0);
  const lastBoundaryTickRef = useRef(speechBoundaryTick);
  const nextBlinkAtRef = useRef(2.6);
  const blinkProgressRef = useRef(0);
  const nodImpulseRef = useRef(0);
  const lastStateRef = useRef<MentorInteractionState>(mentorState);

  const palette = ACCENT_HEX[accent];

  // Shared sculpted materials with deterministic cleanup on unmount
  const materials = useMemo(() => {
    const shell = new THREE.MeshStandardMaterial({
      color: isLight ? "#dce3ec" : "#e2e8f0",
      metalness: 0.25,
      roughness: 0.34,
    });
    const trim = new THREE.MeshStandardMaterial({
      color: isLight ? "#64748b" : "#7c8ea6",
      metalness: 0.55,
      roughness: 0.28,
    });
    const joint = new THREE.MeshStandardMaterial({
      color: isLight ? "#334155" : "#475569",
      metalness: 0.65,
      roughness: 0.35,
    });
    const visorGlass = new THREE.MeshPhysicalMaterial({
      color: "#090f1a",
      metalness: 0.15,
      roughness: 0.12,
      clearcoat: 0.9,
      clearcoatRoughness: 0.15,
    });
    const accentGlow = new THREE.MeshStandardMaterial({
      color: palette.main,
      emissive: new THREE.Color(palette.glow),
      emissiveIntensity: 1.5,
      roughness: 0.2,
      metalness: 0.1,
    });
    const eyeGlow = new THREE.MeshStandardMaterial({
      color: palette.soft,
      emissive: new THREE.Color(palette.main),
      emissiveIntensity: 2.0,
      roughness: 0.1,
      metalness: 0.05,
    });
    const mouthGlow = new THREE.MeshStandardMaterial({
      color: palette.soft,
      emissive: new THREE.Color(palette.glow),
      emissiveIntensity: 1.35,
      roughness: 0.2,
    });

    return {
      shell,
      trim,
      joint,
      visorGlass,
      accentGlow,
      eyeGlow,
      mouthGlow,
    };
  }, [isLight, palette.glow, palette.main, palette.soft]);

  useEffect(() => {
    return () => {
      Object.values(materials).forEach((m) => m.dispose());
    };
  }, [materials]);

  useFrame((state, delta) => {
    if (isPaused || !rootRef.current || !torsoRef.current || !headRef.current) {
      return;
    }

    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const motionScale = reducedMotion
      ? 0
      : motionIntensity === "calm"
        ? 0.55
        : 1.0;

    // Trigger subtle confirmatory nod when entering transcript_ready or completed
    if (mentorState !== lastStateRef.current) {
      if (
        mentorState === "transcript_ready" ||
        mentorState === "completed" ||
        mentorState === "responding"
      ) {
        nodImpulseRef.current = 1.0;
      }
      lastStateRef.current = mentorState;
    }
    nodImpulseRef.current *= Math.exp(-5.0 * dt);

    // Speech boundary pulse
    if (speechBoundaryTick !== lastBoundaryTickRef.current) {
      lastBoundaryTickRef.current = speechBoundaryTick;
      speechPulseRef.current = 1.0;
    } else {
      speechPulseRef.current *= Math.exp(-9.0 * dt);
    }

    // Smooth pointer tracking across workspace
    const ptr = pointerRef.current;
    const ptrActive = Boolean(ptr?.active) && !reducedMotion;
    const targetX = ptrActive ? ptr.targetX : 0;
    const targetY = ptrActive ? ptr.targetY : 0;
    const ptrAlpha = 1 - Math.exp(-(ptrActive ? POINTER_FOLLOW_RATE : POINTER_RETURN_RATE) * dt);

    smoothPtrRef.current.x = lerpVal(smoothPtrRef.current.x, targetX, ptrAlpha);
    smoothPtrRef.current.y = lerpVal(smoothPtrRef.current.y, targetY, ptrAlpha);

    const sx = smoothPtrRef.current.x;
    const sy = smoothPtrRef.current.y;

    // Subtle orbit drag inspect
    const targetDragYaw = dragYawRef.current ?? 0;
    smoothDragYawRef.current = lerpVal(
      smoothDragYawRef.current,
      targetDragYaw,
      1 - Math.exp(-10 * dt)
    );

    // Expressive glowing eye & chest ring tint per state (mutating Three mesh material refs, not useMemo bindings)
    const isWarningState = mentorState === "provider_unavailable";
    const pulseBoost =
      mentorState === "thinking"
        ? 0.6 + Math.sin(t * 5.0) * 0.45
        : mentorState === "listening"
          ? 0.9 + (micLevel ?? 0.25) * 1.1
          : mentorState === "speaking" || mentorState === "responding"
            ? 1.1 + speechPulseRef.current * 0.7
            : mentorState === "completed"
              ? 1.65
              : 1.0;

    const ringMat = chestRingRef.current?.material as THREE.MeshStandardMaterial | undefined;
    if (ringMat) {
      ringMat.emissive.set(isWarningState ? "#f59e0b" : palette.glow);
      ringMat.emissiveIntensity = isWarningState ? 0.85 : pulseBoost;
    }
    const leftEyeMat = leftEyeRef.current?.material as THREE.MeshStandardMaterial | undefined;
    if (leftEyeMat) {
      leftEyeMat.emissive.set(isWarningState ? "#f59e0b" : palette.main);
      leftEyeMat.emissiveIntensity = isWarningState
        ? 0.9
        : mentorState === "completed"
          ? 2.35
          : 1.7 + speechPulseRef.current * 0.5;
    }

    // Root gentle hover + orientation
    const hoverY = reducedMotion ? 0 : Math.sin(t * 1.45) * 0.025 * motionScale;
    rootRef.current.position.y = -0.14 + hoverY;
    rootRef.current.rotation.y = smoothDragYawRef.current + sx * 0.07;

    // Torso subtle lean & shoulder turn
    const animAlpha = 1 - Math.exp(-7.0 * dt);
    let targetTorsoRotY = sx * 0.12 * motionScale;
    let targetTorsoRotX = 0;

    if (!reducedMotion) {
      if (mentorState === "listening") {
        targetTorsoRotX = 0.08 * motionScale; // Attentive forward lean
      } else if (mentorState === "demonstrating" && focusIndex !== null) {
        const idxNorm = (focusIndex - 4) / 4;
        targetTorsoRotY = idxNorm * 0.16 * motionScale;
        targetTorsoRotX = 0.04 * motionScale;
      } else if (mentorState === "provider_unavailable") {
        targetTorsoRotX = 0.05;
      }
    }

    torsoRef.current.rotation.y = lerpVal(torsoRef.current.rotation.y, targetTorsoRotY, animAlpha);
    torsoRef.current.rotation.x = lerpVal(torsoRef.current.rotation.x, targetTorsoRotX, animAlpha);

    // Chest reactor core pulse & ring spin
    if (chestRingRef.current && chestCoreRef.current) {
      const spinSpeed =
        mentorState === "thinking"
          ? 2.2
          : mentorState === "listening"
            ? 1.3
            : 0.45;
      if (!reducedMotion) {
        chestRingRef.current.rotation.z += dt * spinSpeed * motionScale;
      }
      const coreScale = reducedMotion
        ? 1
        : 1 +
          (mentorState === "thinking"
            ? Math.sin(t * 5.2) * 0.12
            : mentorState === "listening"
              ? (micLevel ?? 0.25) * 0.18
              : mentorState === "speaking"
                ? speechPulseRef.current * 0.15
                : Math.sin(t * 2.0) * 0.04) *
            motionScale;
      chestCoreRef.current.scale.setScalar(coreScale);
    }

    // Head tracking & state expressions
    const nodOffset = reducedMotion
      ? 0
      : Math.sin(nodImpulseRef.current * Math.PI) * 0.14 * motionScale;
    let targetHeadYaw = sx * 0.42;
    let targetHeadPitch = -sy * 0.22 + nodOffset;
    let targetHeadRoll = -sx * 0.06 * motionScale;

    if (!reducedMotion) {
      if (mentorState === "thinking") {
        targetHeadRoll += Math.sin(t * 1.4) * 0.09 * motionScale;
        targetHeadYaw += Math.sin(t * 0.9) * 0.08 * motionScale;
        targetHeadPitch -= 0.06 * motionScale;
      } else if (mentorState === "speaking" || mentorState === "responding") {
        targetHeadYaw += Math.sin(t * 2.1) * 0.055 * motionScale;
        targetHeadPitch += Math.sin(t * 3.4) * 0.035 * motionScale;
      } else if (mentorState === "demonstrating" && focusIndex !== null) {
        const idxNorm = (focusIndex - 4) / 4;
        targetHeadYaw = idxNorm * 0.36;
        targetHeadPitch = 0.09;
      } else if (mentorState === "listening") {
        targetHeadPitch += 0.08 * motionScale;
      } else if (mentorState === "provider_unavailable") {
        targetHeadPitch += 0.12;
      }
    }

    headRef.current.rotation.y = lerpVal(headRef.current.rotation.y, targetHeadYaw, animAlpha);
    headRef.current.rotation.x = lerpVal(headRef.current.rotation.x, targetHeadPitch, animAlpha);
    headRef.current.rotation.z = lerpVal(headRef.current.rotation.z, targetHeadRoll, animAlpha);
    if (neckRef.current) {
      neckRef.current.rotation.y = headRef.current.rotation.y * 0.35;
    }

    // Expressive eye pupil tracking + natural irregular blinking
    if (!reducedMotion && t >= nextBlinkAtRef.current && blinkProgressRef.current <= 0) {
      blinkProgressRef.current = 1.0;
      nextBlinkAtRef.current = t + 3.2 + (Math.sin(t * 7.3) * 0.5 + 0.5) * 2.2;
    }
    if (blinkProgressRef.current > 0) {
      blinkProgressRef.current = Math.max(0, blinkProgressRef.current - dt * 5.8);
    }
    const blinkScaleY = reducedMotion
      ? 1
      : 1 - Math.sin(blinkProgressRef.current * Math.PI) * 0.88;

    const eyeOffsetX = THREE.MathUtils.clamp(sx * 0.042, -0.042, 0.042);
    const eyeOffsetY = THREE.MathUtils.clamp(sy * 0.025, -0.025, 0.025);
    const eyeHeightMod =
      mentorState === "completed" ? 0.86 : mentorState === "listening" ? 1.12 : 1.0;

    if (leftEyeRef.current && rightEyeRef.current) {
      leftEyeRef.current.position.x = -0.09 + eyeOffsetX;
      leftEyeRef.current.position.y = 0.02 + eyeOffsetY;
      leftEyeRef.current.scale.y = blinkScaleY * eyeHeightMod;

      rightEyeRef.current.position.x = 0.09 + eyeOffsetX;
      rightEyeRef.current.position.y = 0.02 + eyeOffsetY;
      rightEyeRef.current.scale.y = blinkScaleY * eyeHeightMod;
    }

    // Mouth equalizer bars
    const isSpeaking = mentorState === "speaking" || mentorState === "responding";
    mouthBarRefs.current.forEach((bar, idx) => {
      if (!bar) return;
      const distFromCenter = Math.abs(idx - 2);
      const wave = isSpeaking && !reducedMotion
        ? 0.45 +
          speechPulseRef.current * (1.25 - distFromCenter * 0.22) +
          Math.abs(Math.sin(t * (9.5 + idx * 1.7))) * 0.75
        : mentorState === "listening" && !reducedMotion
          ? 0.4 + (micLevel ?? 0.2) * (1.1 - distFromCenter * 0.2)
          : 0.28;
      bar.scale.y = lerpVal(bar.scale.y, wave, 1 - Math.exp(-16 * dt));
    });

    // Articulated left & right arms
    let lShoulderX = 0.08;
    let lShoulderZ = 0.16;
    let lElbowX = -0.28;
    let rShoulderX = 0.08;
    let rShoulderZ = -0.16;
    let rElbowX = -0.28;
    let rShoulderY = 0;

    if (!reducedMotion) {
      const sway = Math.sin(t * 1.2) * 0.03 * motionScale;
      lShoulderX += sway;
      rShoulderX -= sway;

      if (mentorState === "listening") {
        // Right hand gently raised in attentive listen pose
        rShoulderX = -0.35 * motionScale;
        rShoulderZ = -0.1 * motionScale;
        rElbowX = -0.85 * motionScale;
      } else if (mentorState === "thinking") {
        // Classic Socratic pondering hand pose
        rShoulderX = -0.58 * motionScale;
        rShoulderZ = 0.08 * motionScale;
        rElbowX = -1.25 * motionScale;
        lShoulderX = 0.14 * motionScale;
        lElbowX = -0.42 * motionScale;
      } else if (mentorState === "speaking" || mentorState === "responding") {
        const beat = Math.sin(t * 3.1) * 0.14 * motionScale + speechPulseRef.current * 0.1;
        lShoulderX = -0.26 * motionScale + beat;
        lShoulderZ = 0.24 * motionScale;
        lElbowX = -0.68 * motionScale;
        rShoulderX = -0.3 * motionScale - beat * 0.75;
        rShoulderZ = -0.24 * motionScale;
        rElbowX = -0.72 * motionScale;
      } else if (mentorState === "demonstrating") {
        const idxNorm = focusIndex !== null ? (focusIndex - 4) / 4 : 0;
        rShoulderX = -0.78 * motionScale;
        rShoulderZ = (-0.28 + idxNorm * 0.22) * motionScale;
        rShoulderY = idxNorm * 0.38;
        rElbowX = -0.28 * motionScale;
        lShoulderX = -0.18 * motionScale;
        lElbowX = -0.45 * motionScale;
      } else if (mentorState === "completed") {
        lShoulderX = -0.45 * motionScale;
        lShoulderZ = 0.34 * motionScale;
        lElbowX = -0.65 * motionScale;
        rShoulderX = -0.45 * motionScale;
        rShoulderZ = -0.34 * motionScale;
        rElbowX = -0.65 * motionScale;
      }
    }

    const armAlpha = 1 - Math.exp(-6.5 * dt);
    if (leftShoulderRef.current && leftElbowRef.current) {
      leftShoulderRef.current.rotation.x = lerpVal(leftShoulderRef.current.rotation.x, lShoulderX, armAlpha);
      leftShoulderRef.current.rotation.z = lerpVal(leftShoulderRef.current.rotation.z, lShoulderZ, armAlpha);
      leftElbowRef.current.rotation.x = lerpVal(leftElbowRef.current.rotation.x, lElbowX, armAlpha);
    }
    if (rightShoulderRef.current && rightElbowRef.current) {
      rightShoulderRef.current.rotation.x = lerpVal(rightShoulderRef.current.rotation.x, rShoulderX, armAlpha);
      rightShoulderRef.current.rotation.y = lerpVal(rightShoulderRef.current.rotation.y, rShoulderY, armAlpha);
      rightShoulderRef.current.rotation.z = lerpVal(rightShoulderRef.current.rotation.z, rShoulderZ, armAlpha);
      rightElbowRef.current.rotation.x = lerpVal(rightElbowRef.current.rotation.x, rElbowX, armAlpha);
    }

    if (rightPointerBeamRef.current) {
      const showBeam = mentorState === "demonstrating" && !reducedMotion;
      rightPointerBeamRef.current.visible = showBeam;
      if (showBeam) {
        rightPointerBeamRef.current.scale.y = 0.9 + Math.sin(t * 7.0) * 0.15;
      }
    }
  });

  return (
    <group>
      <ambientLight intensity={isLight ? 0.95 : 0.72} />
      <directionalLight position={[2.8, 3.4, 3.2]} intensity={isLight ? 1.45 : 1.75} />
      <directionalLight position={[-2.6, 1.4, -2.0]} intensity={0.75} color={palette.soft} />
      <pointLight position={[0, 0.3, 1.5]} intensity={0.8} color={palette.main} distance={4.5} />

      <group ref={rootRef} position={[0, -0.14, 0]}>
        {/* Torso assembly */}
        <group ref={torsoRef}>
          {/* Sculpted upper torso */}
          <mesh position={[0, -0.14, 0]} material={materials.shell}>
            <cylinderGeometry args={[0.32, 0.22, 0.56, 28]} />
          </mesh>
          {/* Shoulder yoke trim */}
          <mesh position={[0, 0.1, 0]} material={materials.trim}>
            <cylinderGeometry args={[0.35, 0.31, 0.14, 28]} />
          </mesh>
          {/* Lower waist capsule */}
          <mesh position={[0, -0.45, 0]} material={materials.joint}>
            <cylinderGeometry args={[0.2, 0.16, 0.16, 24]} />
          </mesh>

          {/* Chest reactor bezel & core */}
          <mesh position={[0, -0.05, 0.25]} material={materials.joint}>
            <torusGeometry args={[0.105, 0.018, 16, 36]} />
          </mesh>
          <mesh
            ref={chestRingRef}
            position={[0, -0.05, 0.262]}
            material={materials.accentGlow}
          >
            <torusGeometry args={[0.085, 0.01, 14, 32, Math.PI * 1.45]} />
          </mesh>
          <mesh
            ref={chestCoreRef}
            position={[0, -0.05, 0.255]}
            material={materials.eyeGlow}
          >
            <sphereGeometry args={[0.048, 20, 20]} />
          </mesh>

          {/* Articulated Neck */}
          <group ref={neckRef} position={[0, 0.22, 0]}>
            <mesh material={materials.joint}>
              <cylinderGeometry args={[0.08, 0.1, 0.14, 20]} />
            </mesh>
          </group>

          {/* Articulated Head & Visor */}
          <group ref={headRef} position={[0, 0.48, 0.02]}>
            {/* Outer ceramic helmet dome */}
            <mesh scale={[1.12, 0.94, 0.96]} material={materials.shell}>
              <sphereGeometry args={[0.27, 32, 28]} />
            </mesh>
            {/* Dark visor surround bezel */}
            <mesh
              position={[0, 0, 0.145]}
              scale={[1.02, 0.74, 0.56]}
              material={materials.joint}
            >
              <sphereGeometry args={[0.23, 28, 22]} />
            </mesh>
            {/* Gloss obsidian faceplate */}
            <mesh
              position={[0, 0, 0.175]}
              scale={[0.96, 0.68, 0.5]}
              material={materials.visorGlass}
            >
              <sphereGeometry args={[0.215, 28, 22]} />
            </mesh>

            {/* Left & right ear comms pods */}
            <mesh position={[-0.31, 0.01, -0.02]} rotation={[0, 0, Math.PI / 2]} material={materials.trim}>
              <cylinderGeometry args={[0.075, 0.075, 0.05, 20]} />
            </mesh>
            <mesh position={[-0.338, 0.01, -0.02]} rotation={[0, Math.PI / 2, 0]} material={materials.accentGlow}>
              <torusGeometry args={[0.045, 0.008, 12, 24]} />
            </mesh>
            <mesh position={[0.31, 0.01, -0.02]} rotation={[0, 0, Math.PI / 2]} material={materials.trim}>
              <cylinderGeometry args={[0.075, 0.075, 0.05, 20]} />
            </mesh>
            <mesh position={[0.338, 0.01, -0.02]} rotation={[0, Math.PI / 2, 0]} material={materials.accentGlow}>
              <torusGeometry args={[0.045, 0.008, 12, 24]} />
            </mesh>

            {/* Expressive tracking LED eyes */}
            <mesh
              ref={leftEyeRef}
              position={[-0.09, 0.02, 0.278]}
              scale={[1, 1, 0.45]}
              material={materials.eyeGlow}
            >
              <sphereGeometry args={[0.036, 18, 18]} />
            </mesh>
            <mesh
              ref={rightEyeRef}
              position={[0.09, 0.02, 0.278]}
              scale={[1, 1, 0.45]}
              material={materials.eyeGlow}
            >
              <sphereGeometry args={[0.036, 18, 18]} />
            </mesh>

            {/* 5-bar waveform mouth LED equalizer */}
            {[-0.056, -0.028, 0, 0.028, 0.056].map((xPos, idx) => (
              <mesh
                key={idx}
                ref={(el) => {
                  mouthBarRefs.current[idx] = el;
                }}
                position={[xPos, -0.078, 0.272]}
                material={materials.mouthGlow}
              >
                <boxGeometry args={[0.014, 0.032, 0.01]} />
              </mesh>
            ))}
          </group>

          {/* Left Arm */}
          <group ref={leftShoulderRef} position={[-0.41, 0.08, 0]}>
            <mesh material={materials.joint}>
              <sphereGeometry args={[0.082, 18, 18]} />
            </mesh>
            <mesh position={[0, -0.15, 0]} material={materials.shell}>
              <capsuleGeometry args={[0.058, 0.16, 10, 18]} />
            </mesh>
            <group ref={leftElbowRef} position={[0, -0.31, 0]}>
              <mesh material={materials.trim}>
                <sphereGeometry args={[0.06, 16, 16]} />
              </mesh>
              <mesh position={[0, -0.14, 0]} material={materials.shell}>
                <capsuleGeometry args={[0.052, 0.14, 10, 18]} />
              </mesh>
              {/* Simplified articulated hand */}
              <mesh position={[0, -0.27, 0.01]} material={materials.joint}>
                <sphereGeometry args={[0.055, 16, 16]} />
              </mesh>
            </group>
          </group>

          {/* Right Arm */}
          <group ref={rightShoulderRef} position={[0.41, 0.08, 0]}>
            <mesh material={materials.joint}>
              <sphereGeometry args={[0.082, 18, 18]} />
            </mesh>
            <mesh position={[0, -0.15, 0]} material={materials.shell}>
              <capsuleGeometry args={[0.058, 0.16, 10, 18]} />
            </mesh>
            <group ref={rightElbowRef} position={[0, -0.31, 0]}>
              <mesh material={materials.trim}>
                <sphereGeometry args={[0.06, 16, 16]} />
              </mesh>
              <mesh position={[0, -0.14, 0]} material={materials.shell}>
                <capsuleGeometry args={[0.052, 0.14, 10, 18]} />
              </mesh>
              {/* Hand + fingertip emitter node */}
              <mesh position={[0, -0.27, 0.01]} material={materials.joint}>
                <sphereGeometry args={[0.055, 16, 16]} />
              </mesh>
              <mesh position={[0, -0.31, 0.035]} material={materials.accentGlow}>
                <sphereGeometry args={[0.022, 14, 14]} />
              </mesh>
              {/* Holographic replay beam when demonstrating */}
              <mesh
                ref={rightPointerBeamRef}
                visible={false}
                position={[0, -0.46, 0.05]}
                material={materials.accentGlow}
              >
                <cylinderGeometry args={[0.006, 0.016, 0.24, 12]} />
              </mesh>
            </group>
          </group>
        </group>
      </group>
    </group>
  );
}

export function AtlasRobot3D({
  reducedMotion,
  mentorState,
  micLevel,
  speechBoundaryTick = 0,
  focusIndex = null,
  theme,
  graphicsQuality,
  accent,
  motionIntensity,
}: AtlasRobot3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const pointerRef = useRef<PointerTrackingState>({
    targetX: 0,
    targetY: 0,
    active: false,
  });
  const dragYawRef = useRef(0);
  const draggingRef = useRef<{ active: boolean; startX: number; baseYaw: number }>({
    active: false,
    startX: 0,
    baseYaw: 0,
  });
  const touchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [webglOk] = useState<boolean>(() => isWebGLAvailable());
  const [contextLost, setContextLost] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [isVisible, setIsVisible] = useState(true);
  const [isTabActive, setIsTabActive] = useState(true);

  const userSelected2D = graphicsQuality === "2d";
  const canUseWebGL = webglOk && !userSelected2D && !contextLost;

  // Workspace-wide passive pointer & touch tracking (identical smoothness to MentorPointCloud)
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

    const resetPointer = () => {
      pointerRef.current.targetX = 0;
      pointerRef.current.targetY = 0;
      pointerRef.current.active = false;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (draggingRef.current.active) {
        const deltaX = e.clientX - draggingRef.current.startX;
        dragYawRef.current = THREE.MathUtils.clamp(
          draggingRef.current.baseYaw + deltaX * 0.008,
          -0.85,
          0.85
        );
      }
      updateNormalizedPointer(e.clientX, e.clientY);
    };

    const onPointerUp = () => {
      draggingRef.current.active = false;
    };

    const onTouchMove = (e: TouchEvent) => {
      const touch = e.touches[0];
      if (!touch) return;
      updateNormalizedPointer(touch.clientX, touch.clientY);
      if (touchTimerRef.current) clearTimeout(touchTimerRef.current);
      touchTimerRef.current = setTimeout(resetPointer, 1400);
    };

    const onWindowBlur = () => resetPointer();

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    window.addEventListener("pointercancel", onPointerUp, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("blur", onWindowBlur);
    document.addEventListener("mouseleave", resetPointer);

    return () => {
      if (touchTimerRef.current) clearTimeout(touchTimerRef.current);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("blur", onWindowBlur);
      document.removeEventListener("mouseleave", resetPointer);
    };
  }, []);

  // Pause rendering when container off-screen or browser tab inactive
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const obs = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) setIsVisible(entry.isIntersecting);
      },
      { threshold: 0.05 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const onVis = () => setIsTabActive(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  const isLight = theme === "light";
  const isPaused = !isVisible || !isTabActive;

  if (!canUseWebGL) {
    return (
      <AtlasFallback2D
        mentorState={mentorState}
        accent={accent}
        userSelected2D={userSelected2D}
        isUnexpectedFailure={!userSelected2D && (!webglOk || contextLost)}
        canRetry={retryCount < 2}
        onRetry={() => {
          setContextLost(false);
          setRetryCount((c) => c + 1);
        }}
      />
    );
  }

  return (
    <AtlasWebGLErrorBoundary
      resetKey={retryCount}
      fallback={
        <AtlasFallback2D
          mentorState={mentorState}
          accent={accent}
          userSelected2D={false}
          isUnexpectedFailure={true}
          canRetry={retryCount < 2}
          onRetry={() => setRetryCount((c) => c + 1)}
        />
      }
    >
      <div
        ref={containerRef}
        data-testid="atlas-3d-stage"
        onPointerDown={(e) => {
          draggingRef.current = {
            active: true,
            startX: e.clientX,
            baseYaw: dragYawRef.current,
          };
        }}
        onDoubleClick={() => {
          dragYawRef.current = 0;
        }}
        title="Move cursor to interact, drag to inspect, double-click to recenter"
        className="relative h-full w-full cursor-grab touch-pan-y select-none active:cursor-grabbing"
      >
        <Canvas
          key={retryCount}
          dpr={graphicsQuality === "low" ? [1, 1] : [1, 1.75]}
          camera={{ position: [0, 0.08, 2.35], fov: 38 }}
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
            const onRestored = () => setContextLost(false);
            canvas.addEventListener("webglcontextlost", onLost);
            canvas.addEventListener("webglcontextrestored", onRestored);
          }}
        >
          <AtlasRigScene
            reducedMotion={reducedMotion}
            mentorState={mentorState}
            micLevel={micLevel}
            speechBoundaryTick={speechBoundaryTick}
            focusIndex={focusIndex}
            isPaused={isPaused}
            isLight={isLight}
            accent={accent}
            motionIntensity={motionIntensity}
            pointerRef={pointerRef}
            dragYawRef={dragYawRef}
          />
        </Canvas>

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
    </AtlasWebGLErrorBoundary>
  );
}
