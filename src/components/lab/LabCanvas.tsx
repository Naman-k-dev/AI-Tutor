"use client";

import React, { useEffect, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Edges, Grid, OrbitControls, Text } from "@react-three/drei";
import { RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import * as THREE from "three";
import { PRACTICE_ARRAY, PRACTICE_TARGET } from "@/lib/concept-card";
import type { GraphicsQualityPreference } from "@/lib/preferences";
import type { ReplayStep } from "@/lib/tutor-schemas";
import {
  ArrayFallback2D,
  type LearnerArrayDraft,
} from "@/components/lab/ArrayFallback2D";

interface LabCanvasProps {
  replayStep: ReplayStep | null;
  completedFoundIndex?: number | null;
  activeTutoring?: boolean;
  draft?: LearnerArrayDraft;
  onChangeDraft?: (next: LearnerArrayDraft) => void;
  onInsertDraftToComposer?: (summary: string) => void;
  reducedMotion: boolean;
  theme?: "light" | "dark";
  graphicsQuality?: GraphicsQualityPreference;
}

const EMPTY_DRAFT: LearnerArrayDraft = { low: null, high: null, mid: null };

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
  completedFoundIndex: number | null;
  isInteractiveDraftMode: boolean;
  draft: LearnerArrayDraft;
  selectedIdx: number | null;
  onSelect: (idx: number) => void;
  reducedMotion: boolean;
  isLight: boolean;
}

function ArrayBlock({
  index,
  value,
  replayStep,
  completedFoundIndex,
  isInteractiveDraftMode,
  draft,
  selectedIdx,
  onSelect,
  reducedMotion,
  isLight,
}: ArrayBlockProps) {
  const groupRef = useRef<THREE.Group>(null);
  const { invalidate } = useThree();

  const xPos = (index - 4) * 1.18;
  const isMid = replayStep?.mid === index;
  const isFoundInReplay = isMid && replayStep?.comparison === "eq";
  const isFoundSummary =
    replayStep === null && completedFoundIndex === index;
  const isInRange =
    replayStep === null ||
    (index >= replayStep.low && index <= replayStep.high);
  const isEliminated =
    (replayStep !== null && !isInRange) ||
    (replayStep === null &&
      completedFoundIndex !== null &&
      completedFoundIndex !== index);

  const isDraftLow = isInteractiveDraftMode && draft.low === index;
  const isDraftMid = isInteractiveDraftMode && draft.mid === index;
  const isDraftHigh = isInteractiveDraftMode && draft.high === index;
  const isSelected = isInteractiveDraftMode && selectedIdx === index;
  const isInDraftRange =
    isInteractiveDraftMode &&
    draft.low !== null &&
    draft.high !== null &&
    index >= Math.min(draft.low, draft.high) &&
    index <= Math.max(draft.low, draft.high);

  const targetY =
    isFoundInReplay || isFoundSummary
      ? 0.56
      : isMid
        ? 0.44
        : isSelected || isDraftMid
          ? 0.30
          : isDraftLow || isDraftHigh
            ? 0.22
            : isEliminated
              ? -0.18
              : 0.12;
  const targetScale = isEliminated ? 0.88 : isSelected ? 1.05 : 1;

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

  const blockColor = isLight
    ? isFoundInReplay || isFoundSummary
      ? "#D4E8E5"
      : isMid
        ? "#E4EAD9"
        : isSelected || isDraftLow || isDraftMid || isDraftHigh
          ? "#E3EBDC"
          : isEliminated
            ? "#E7E3D7"
            : "#FFFFFF"
    : isFoundInReplay || isFoundSummary
      ? "#1F3B38"
      : isMid
        ? "#373524"
        : isSelected || isDraftLow || isDraftMid || isDraftHigh
          ? "#2A3320"
          : isEliminated
            ? "#131610"
            : "#20251D";

  const edgeColor = isLight
    ? isFoundInReplay || isFoundSummary || isMid
      ? "#37625D"
      : isSelected || isDraftLow || isDraftMid || isDraftHigh
        ? "#526B50"
        : isEliminated
          ? "#C7C2B4"
          : replayStep !== null && isInRange
            ? "#37625D"
            : isInDraftRange
              ? "#7E8F77"
              : "#9AAA95"
    : isFoundInReplay || isFoundSummary
      ? "#7FA8A3"
      : isMid
        ? "#F0E5C8"
        : isSelected || isDraftLow || isDraftMid || isDraftHigh
          ? "#C9D4B8"
          : isEliminated
            ? "#2A2F26"
            : replayStep !== null && isInRange
              ? "#7FA8A3"
              : isInDraftRange
                ? "#7FA8A3"
                : "#4B5443";

  const valueColor = isLight
    ? isEliminated
      ? "#889184"
      : "#263327"
    : isFoundInReplay || isFoundSummary
      ? "#A5CFC9"
      : isEliminated
        ? "#555D4D"
        : "#F0E5C8";

  const subColor = isLight ? "#52634B" : "#9BA490";

  let markerLabel: string | null = null;
  if (replayStep) {
    if (isFoundInReplay) markerLabel = "FOUND";
    else if (isMid) markerLabel = "MID";
    else if (index === replayStep.low && index === replayStep.high)
      markerLabel = "L / H";
    else if (index === replayStep.low) markerLabel = "LOW";
    else if (index === replayStep.high) markerLabel = "HIGH";
  } else if (isFoundSummary) {
    markerLabel = "FOUND";
  } else if (isInteractiveDraftMode) {
    const tags: string[] = [];
    if (isDraftLow) tags.push("L?");
    if (isDraftMid) tags.push("M?");
    if (isDraftHigh) tags.push("H?");
    if (tags.length > 0) markerLabel = tags.join("/");
  }

  return (
    <group
      ref={groupRef}
      position={[xPos, targetY, 0]}
      onClick={(e) => {
        if (!isInteractiveDraftMode) return;
        e.stopPropagation();
        onSelect(index);
      }}
      onPointerOver={() => {
        if (isInteractiveDraftMode && typeof document !== "undefined") {
          document.body.style.cursor = "pointer";
        }
      }}
      onPointerOut={() => {
        if (typeof document !== "undefined") {
          document.body.style.cursor = "auto";
        }
      }}
    >
      <mesh>
        <boxGeometry args={[0.96, 1.05, 0.65]} />
        <meshStandardMaterial
          color={blockColor}
          roughness={0.38}
          metalness={0.18}
          transparent={isEliminated}
          opacity={isEliminated ? 0.45 : 1}
        />
        <Edges threshold={15} color={edgeColor} />
      </mesh>

      <Text
        position={[0, 0.1, 0.34]}
        fontSize={0.32}
        color={valueColor}
        anchorX="center"
        anchorY="middle"
      >
        {String(value)}
      </Text>

      <Text
        position={[0, -0.26, 0.34]}
        fontSize={0.16}
        color={subColor}
        anchorX="center"
        anchorY="middle"
      >
        {`[${index}]`}
      </Text>

      {markerLabel && (
        <Text
          position={[0, 0.78, 0]}
          fontSize={0.15}
          color={
            isLight
              ? "#37625D"
              : isFoundInReplay || isFoundSummary
                ? "#7FA8A3"
                : "#F0E5C8"
          }
          anchorX="center"
          anchorY="middle"
        >
          {markerLabel}
        </Text>
      )}
    </group>
  );
}

export function LabCanvas({
  replayStep,
  completedFoundIndex = null,
  activeTutoring = false,
  draft = EMPTY_DRAFT,
  onChangeDraft,
  onInsertDraftToComposer,
  reducedMotion,
  theme = "dark",
  graphicsQuality = "auto",
}: LabCanvasProps) {
  const [webglOk] = useState<boolean>(() => isWebGLSupported());
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const controlsRef = useRef<React.ComponentRef<typeof OrbitControls> | null>(
    null
  );

  const isLight = theme === "light";
  const isInteractiveDraftMode =
    activeTutoring && replayStep === null && completedFoundIndex === null;

  const fallbackEl = (
    <ArrayFallback2D
      replayStep={replayStep}
      completedFoundIndex={completedFoundIndex}
      activeTutoring={activeTutoring}
      draft={draft}
      onChangeDraft={onChangeDraft}
      onInsertDraftToComposer={onInsertDraftToComposer}
    />
  );

  if (!webglOk || graphicsQuality === "2d") {
    return fallbackEl;
  }

  const handleZoom = (factor: number) => {
    const ctrl = controlsRef.current;
    if (!ctrl?.object) return;
    const cam = ctrl.object as THREE.PerspectiveCamera;
    const len = cam.position.length();
    const nextLen = THREE.MathUtils.clamp(len * factor, 5.8, 13.5);
    cam.position.setLength(nextLen);
    ctrl.update();
  };

  const handleResetCamera = () => {
    const ctrl = controlsRef.current;
    if (!ctrl?.object) return;
    const cam = ctrl.object as THREE.PerspectiveCamera;
    cam.position.set(0, 1.85, 8.8);
    ctrl.target.set(0, 0, 0);
    ctrl.update();
  };

  const hasDraftMarkers =
    draft.low !== null || draft.mid !== null || draft.high !== null;

  const formatDraftNote = () => {
    const items: string[] = [];
    if (draft.low !== null)
      items.push(`low=${draft.low} (val ${PRACTICE_ARRAY[draft.low]})`);
    if (draft.mid !== null)
      items.push(`mid=${draft.mid} (val ${PRACTICE_ARRAY[draft.mid]})`);
    if (draft.high !== null)
      items.push(`high=${draft.high} (val ${PRACTICE_ARRAY[draft.high]})`);
    return `Unverified draft pointers: ${items.join(", ")}.`;
  };

  const replayComparisonText = replayStep
    ? replayStep.comparison === "lt"
      ? `array[${replayStep.mid}] = ${replayStep.midValue} < ${PRACTICE_TARGET} → update low = ${replayStep.nextLow}`
      : replayStep.comparison === "gt"
        ? `array[${replayStep.mid}] = ${replayStep.midValue} > ${PRACTICE_TARGET} → update high = ${replayStep.nextHigh}`
        : `array[${replayStep.mid}] = ${replayStep.midValue} == ${PRACTICE_TARGET} → FOUND`
    : null;

  return (
    <WebGLErrorBoundary fallback={fallbackEl}>
      <div
        className="flex flex-col gap-2"
        role="region"
        aria-label="Holographic 3D Binary Search Array Laboratory"
      >
        <div
          className={`relative h-[220px] w-full overflow-hidden rounded border border-[var(--mw-outline-variant)] sm:h-[250px] ${
            isLight ? "bg-[#EDE9DC]" : "bg-[#0F110D]"
          }`}
        >
          <Canvas
            frameloop="demand"
            dpr={[1, 1.75]}
            camera={{
              position: [
                0,
                1.85,
                typeof window !== "undefined" && window.innerWidth < 640
                  ? 11.4
                  : 8.8,
              ],
              fov: 36,
            }}
          >
            <color
              attach="background"
              args={[isLight ? "#EDE9DC" : "#0F110D"]}
            />
            <ambientLight intensity={isLight ? 0.95 : 0.78} />
            <directionalLight
              position={[4, 7, 6]}
              intensity={1.1}
              color={isLight ? "#FFFFFF" : "#F0E5C8"}
            />
            <directionalLight
              position={[-5, 3, -4]}
              intensity={0.45}
              color={isLight ? "#7FA8A3" : "#7FA8A3"}
            />

            <Grid
              position={[0, -0.75, 0]}
              args={[14, 6]}
              cellSize={0.6}
              cellThickness={0.5}
              cellColor={isLight ? "#D6DECE" : "#20251D"}
              sectionSize={2.4}
              sectionThickness={0.8}
              sectionColor={isLight ? "#B8C4AF" : "#363E31"}
              fadeDistance={18}
              infiniteGrid={false}
            />

            {PRACTICE_ARRAY.map((val, idx) => (
              <ArrayBlock
                key={idx}
                index={idx}
                value={val}
                replayStep={replayStep}
                completedFoundIndex={completedFoundIndex}
                isInteractiveDraftMode={isInteractiveDraftMode}
                draft={draft}
                selectedIdx={selectedIdx}
                onSelect={(i) =>
                  setSelectedIdx((prev) => (prev === i ? null : i))
                }
                reducedMotion={reducedMotion}
                isLight={isLight}
              />
            ))}

            <OrbitControls
              ref={controlsRef}
              enablePan={false}
              enableZoom={true}
              minDistance={5.8}
              maxDistance={13.5}
              minPolarAngle={Math.PI / 4}
              maxPolarAngle={Math.PI / 2.05}
              minAzimuthAngle={-Math.PI / 4.5}
              maxAzimuthAngle={Math.PI / 4.5}
            />
          </Canvas>

          {/* Top-right 3D camera zoom & reset toolbar */}
          <div className="absolute right-2.5 top-2.5 flex items-center gap-1">
            <button
              type="button"
              onClick={() => handleZoom(0.84)}
              aria-label="Zoom in 3D array"
              title="Zoom in"
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface-container)]/90 text-[var(--mw-on-surface)] hover:bg-[var(--mw-surface-high)]"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleZoom(1.18)}
              aria-label="Zoom out 3D array"
              title="Zoom out"
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface-container)]/90 text-[var(--mw-on-surface)] hover:bg-[var(--mw-surface-high)]"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleResetCamera}
              aria-label="Reset 3D camera"
              title="Reset camera"
              className="inline-flex h-7 cursor-pointer items-center gap-1 rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface-container)]/90 px-2 text-[11px] text-[var(--mw-on-surface)] hover:bg-[var(--mw-surface-high)]"
            >
              <RotateCcw className="h-3 w-3" />
              <span className="hidden sm:inline">Reset</span>
            </button>
          </div>

          <div className="pointer-events-none absolute bottom-2 left-3 right-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--mw-on-surface-muted)]">
            <span className="hidden sm:inline">
              {isInteractiveDraftMode
                ? "Click a block or use keys below to mark unverified L?/M?/H?"
                : "Drag to orbit · Scroll or use +/- to zoom"}
            </span>
            <span className="font-mono-num ml-auto text-[var(--mw-secondary)] sm:ml-0">
              {replayComparisonText
                ? replayComparisonText
                : completedFoundIndex !== null
                  ? `Found at index ${completedFoundIndex}`
                  : "UNVERIFIED LEARNER DRAFT STAGE"}
            </span>
          </div>
        </div>

        {/* Keyboard-accessible index selector + Learner Draft Marker Controls */}
        {isInteractiveDraftMode && (
          <div className="flex flex-col gap-1.5 rounded border border-dashed border-[var(--mw-outline-variant)] bg-[var(--mw-surface)] px-3 py-2 text-[11px]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Select array block by keyboard">
                <span className="mr-1 font-mono-num text-[10px] uppercase text-[var(--mw-on-surface-muted)]">
                  Index:
                </span>
                {PRACTICE_ARRAY.map((val, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() =>
                      setSelectedIdx((prev) => (prev === idx ? null : idx))
                    }
                    aria-pressed={selectedIdx === idx}
                    aria-label={`Select 3D index ${idx}, value ${val}`}
                    className={`font-mono-num cursor-pointer rounded border px-1.5 py-0.5 text-[11px] ${
                      selectedIdx === idx
                        ? "border-[var(--mw-primary)] bg-[var(--mw-primary)] text-[var(--mw-on-primary)]"
                        : "border-[var(--mw-outline-variant)] bg-[var(--mw-surface-container)] text-[var(--mw-on-surface)]"
                    }`}
                  >
                    {idx}
                  </button>
                ))}
              </div>
              <span className="font-mono-num text-[10px] uppercase text-[var(--mw-on-surface-muted)]">
                Unverified Draft
              </span>
            </div>

            {(selectedIdx !== null || hasDraftMarkers) && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--mw-outline-variant)] pt-1.5">
                <span className="font-mono-num text-[var(--mw-on-surface-muted)]">
                  {selectedIdx !== null
                    ? `Selected [${selectedIdx}] = ${PRACTICE_ARRAY[selectedIdx]} · Mark as unverified:`
                    : formatDraftNote()}
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {selectedIdx !== null && onChangeDraft && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          onChangeDraft({ ...draft, low: selectedIdx })
                        }
                        className="cursor-pointer rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface-container)] px-2 py-0.5 text-[var(--mw-on-surface)] hover:bg-[var(--mw-surface-high)]"
                      >
                        Mark Draft L
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onChangeDraft({ ...draft, mid: selectedIdx })
                        }
                        className="cursor-pointer rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface-container)] px-2 py-0.5 text-[var(--mw-on-surface)] hover:bg-[var(--mw-surface-high)]"
                      >
                        Mark Draft M
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onChangeDraft({ ...draft, high: selectedIdx })
                        }
                        className="cursor-pointer rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface-container)] px-2 py-0.5 text-[var(--mw-on-surface)] hover:bg-[var(--mw-surface-high)]"
                      >
                        Mark Draft H
                      </button>
                    </>
                  )}
                  {hasDraftMarkers && onInsertDraftToComposer && (
                    <button
                      type="button"
                      onClick={() => onInsertDraftToComposer(formatDraftNote())}
                      className="cursor-pointer rounded border border-[var(--mw-outline)] bg-[var(--mw-surface-container)] px-2 py-0.5 font-medium text-[var(--mw-secondary)] hover:bg-[var(--mw-surface-high)]"
                    >
                      Transfer to Composer
                    </button>
                  )}
                  {hasDraftMarkers && onChangeDraft && (
                    <button
                      type="button"
                      onClick={() => onChangeDraft(EMPTY_DRAFT)}
                      className="cursor-pointer rounded border border-[var(--mw-outline-variant)] px-2 py-0.5 text-[var(--mw-on-surface-muted)] hover:text-[var(--mw-on-surface)]"
                    >
                      Reset Markers
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </WebGLErrorBoundary>
  );
}
