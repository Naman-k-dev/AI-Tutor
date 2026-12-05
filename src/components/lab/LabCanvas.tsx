"use client";

import React, { useEffect, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Edges, Grid, OrbitControls, Text } from "@react-three/drei";
import * as THREE from "three";
import { PRACTICE_ARRAY } from "@/lib/concept-card";
import type { ReplayStep } from "@/lib/tutor-schemas";
import { ArrayFallback2D } from "@/components/lab/ArrayFallback2D";

interface LabCanvasProps {
  replayStep: ReplayStep | null;
  reducedMotion: boolean;
}

class WebGLErrorBoundary extends React.Component<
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

function isWebGLSupported(): boolean {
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

interface ArrayBlockProps {
  index: number;
  value: number;
  replayStep: ReplayStep | null;
  reducedMotion: boolean;
}

function ArrayBlock({
  index,
  value,
  replayStep,
  reducedMotion,
}: ArrayBlockProps) {
  const groupRef = useRef<THREE.Group>(null);
  const { invalidate } = useThree();

  const xPos = (index - 4) * 1.18;
  const isMid = replayStep?.mid === index;
  const isFound = isMid && replayStep?.comparison === "eq";
  const isInRange =
    replayStep === null ||
    (index >= replayStep.low && index <= replayStep.high);
  const isEliminated = replayStep !== null && !isInRange;

  const targetY = isFound ? 0.55 : isMid ? 0.42 : isEliminated ? -0.18 : 0.12;
  const targetScale = isEliminated ? 0.88 : 1;

  useEffect(() => {
    if (reducedMotion && groupRef.current) {
      groupRef.current.position.y = targetY;
      groupRef.current.scale.setScalar(targetScale);
    }
    invalidate();
  }, [targetY, targetScale, reducedMotion, invalidate]);

  useFrame((_, delta) => {
    if (!groupRef.current || reducedMotion) return;
    const speed = Math.min(1, delta * 10);
    const dy = targetY - groupRef.current.position.y;
    const ds = targetScale - groupRef.current.scale.x;
    if (Math.abs(dy) > 0.002 || Math.abs(ds) > 0.002) {
      groupRef.current.position.y += dy * speed;
      groupRef.current.scale.setScalar(groupRef.current.scale.x + ds * speed);
      invalidate();
    }
  });

  const blockColor = isFound
    ? "#0F3D3E"
    : isMid
      ? "#3B2F13"
      : isEliminated
        ? "#0A101D"
        : "#111C2D";

  const edgeColor = isFound
    ? "#5EEAD4"
    : isMid
      ? "#FBBF24"
      : isEliminated
        ? "#1E293B"
        : replayStep !== null && isInRange
          ? "#5EEAD4"
          : "#334155";

  const valueColor = isFound
    ? "#5EEAD4"
    : isMid
      ? "#FBBF24"
      : isEliminated
        ? "#475569"
        : "#F1F5F9";

  const markerLabel =
    replayStep === null
      ? null
      : isFound
        ? "FOUND"
        : isMid
          ? "MID"
          : index === replayStep.low && index === replayStep.high
            ? "LOW / HIGH"
            : index === replayStep.low
              ? "LOW"
              : index === replayStep.high
                ? "HIGH"
                : null;

  return (
    <group ref={groupRef} position={[xPos, targetY, 0]}>
      <mesh castShadow receiveShadow>
        <boxGeometry args={[0.96, 1.05, 0.65]} />
        <meshStandardMaterial
          color={blockColor}
          roughness={0.38}
          metalness={0.22}
          transparent={isEliminated}
          opacity={isEliminated ? 0.45 : 1}
        />
        <Edges threshold={15} color={edgeColor} />
      </mesh>

      {/* Element Value */}
      <Text
        position={[0, 0.1, 0.34]}
        fontSize={0.32}
        color={valueColor}
        anchorX="center"
        anchorY="middle"
      >
        {String(value)}
      </Text>

      {/* Zero-based index */}
      <Text
        position={[0, -0.26, 0.34]}
        fontSize={0.16}
        color="#94A3B8"
        anchorX="center"
        anchorY="middle"
      >
        {`[${index}]`}
      </Text>

      {/* Post-run replay pointer label */}
      {markerLabel && (
        <Text
          position={[0, 0.78, 0]}
          fontSize={0.16}
          color={isFound ? "#5EEAD4" : isMid ? "#FBBF24" : "#94A3B8"}
          anchorX="center"
          anchorY="middle"
        >
          {markerLabel}
        </Text>
      )}
    </group>
  );
}

export function LabCanvas({ replayStep, reducedMotion }: LabCanvasProps) {
  const [webglOk] = useState<boolean>(() => isWebGLSupported());

  if (!webglOk) {
    return <ArrayFallback2D replayStep={replayStep} />;
  }

  return (
    <WebGLErrorBoundary fallback={<ArrayFallback2D replayStep={replayStep} />}>
      <div
        className="relative h-[260px] w-full overflow-hidden rounded-lg border border-slate-700/50 bg-[#080D17] sm:h-[320px]"
        role="region"
        aria-label="Interactive 3D Binary Search Array Laboratory"
      >
        {webglOk === null ? (
          <div className="flex h-full items-center justify-center text-xs text-[#94A3B8]">
            Initializing 3D Search Laboratory...
          </div>
        ) : (
          <Canvas
            frameloop="demand"
            dpr={[1, 1.75]}
            camera={{ position: [0, 1.85, 8.8], fov: 36 }}
          >
            <color attach="background" args={["#080D17"]} />
            <ambientLight intensity={0.7} />
            <directionalLight position={[4, 7, 6]} intensity={1.15} color="#F1F5F9" />
            <directionalLight position={[-5, 3, -4]} intensity={0.45} color="#5EEAD4" />

            <Grid
              position={[0, -0.75, 0]}
              args={[14, 6]}
              cellSize={0.6}
              cellThickness={0.5}
              cellColor="#1E293B"
              sectionSize={2.4}
              sectionThickness={0.8}
              sectionColor="#334155"
              fadeDistance={18}
              infiniteGrid={false}
            />

            {PRACTICE_ARRAY.map((val, idx) => (
              <ArrayBlock
                key={idx}
                index={idx}
                value={val}
                replayStep={replayStep}
                reducedMotion={reducedMotion}
              />
            ))}

            <OrbitControls
              enablePan={false}
              enableZoom={true}
              minDistance={6}
              maxDistance={13}
              minPolarAngle={Math.PI / 4}
              maxPolarAngle={Math.PI / 2.05}
              minAzimuthAngle={-Math.PI / 5}
              maxAzimuthAngle={Math.PI / 5}
            />
          </Canvas>
        )}

        <div className="pointer-events-none absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-[11px] text-[#94A3B8]">
          <span className="hidden sm:inline">Drag to orbit · Scroll to zoom</span>
          <span className="font-mono-num ml-auto sm:ml-0">
            {replayStep
              ? `Replay Step ${replayStep.iteration} · Inspected: ${replayStep.inspectedCount}`
              : "Neutral State · 9 Sorted Blocks"}
          </span>
        </div>
      </div>
    </WebGLErrorBoundary>
  );
}
