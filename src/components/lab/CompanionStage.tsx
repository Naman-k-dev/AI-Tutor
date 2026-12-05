"use client";

import dynamic from "next/dynamic";
import type { MentorInteractionState } from "@/components/lab/MentorPointCloud";
import type {
  AtlasAccentPreference,
  AtlasMotionPreference,
  CompanionPreference,
  GraphicsQualityPreference,
} from "@/lib/preferences";

const MentorPointCloud = dynamic(
  () =>
    import("@/components/lab/MentorPointCloud").then(
      (mod) => mod.MentorPointCloud
    ),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center font-mono-num text-[11px] text-[var(--mw-on-surface-muted)]">
        Loading MIDWAY...
      </div>
    ),
  }
);

const AtlasRobot3D = dynamic(
  () =>
    import("@/components/lab/AtlasRobot3D").then((mod) => mod.AtlasRobot3D),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center font-mono-num text-[11px] text-[var(--mw-on-surface-muted)]">
        Loading ATLAS...
      </div>
    ),
  }
);

interface CompanionStageProps {
  companion: CompanionPreference;
  reducedMotion: boolean;
  mentorState: MentorInteractionState;
  micLevel: number | null;
  speechBoundaryTick?: number;
  focusIndex?: number | null;
  theme: "light" | "dark";
  graphicsQuality: GraphicsQualityPreference;
  atlasAccent: AtlasAccentPreference;
  atlasMotionIntensity: AtlasMotionPreference;
  onParticleCountChange?: (count: number) => void;
}

function MinimalCompanion2D({
  mentorState,
  reducedMotion,
}: {
  mentorState: MentorInteractionState;
  reducedMotion: boolean;
}) {
  const isPulsing =
    !reducedMotion &&
    (mentorState === "listening" ||
      mentorState === "thinking" ||
      mentorState === "speaking" ||
      mentorState === "demonstrating");

  return (
    <div
      data-testid="minimal-companion-stage"
      className="flex h-full w-full flex-col items-center justify-center gap-2.5 px-4 py-4"
    >
      <div
        className={`relative flex h-24 w-24 items-center justify-center rounded-full border border-[var(--mw-outline)] bg-[var(--mw-surface-container)] ${
          isPulsing ? "ring-2 ring-[var(--mw-secondary)]/40" : ""
        }`}
      >
        <svg
          viewBox="0 0 80 80"
          className="h-14 w-14 text-[var(--mw-secondary)]"
          aria-label="Minimal MIDWAY companion indicator"
        >
          <circle
            cx="40"
            cy="40"
            r="30"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeOpacity="0.35"
          />
          <circle
            cx="40"
            cy="40"
            r="16"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
          />
          <circle
            cx="40"
            cy="40"
            r="5.5"
            fill="currentColor"
            className={isPulsing ? "animate-pulse" : ""}
          />
        </svg>
      </div>
      <span className="font-mono-num text-[11px] tracking-wide text-[var(--mw-on-surface-muted)]">
        Minimal Companion · Low Resource
      </span>
    </div>
  );
}

/**
 * Renders exactly one active learning companion ("midway", "atlas", or "minimal")
 * at a time so multiple WebGL scenes never run concurrently.
 */
export function CompanionStage({
  companion,
  reducedMotion,
  mentorState,
  micLevel,
  speechBoundaryTick = 0,
  focusIndex = null,
  theme,
  graphicsQuality,
  atlasAccent,
  atlasMotionIntensity,
  onParticleCountChange,
}: CompanionStageProps) {
  if (companion === "minimal") {
    return (
      <MinimalCompanion2D
        mentorState={mentorState}
        reducedMotion={reducedMotion}
      />
    );
  }

  if (companion === "atlas") {
    return (
      <AtlasRobot3D
        reducedMotion={reducedMotion}
        mentorState={mentorState}
        micLevel={micLevel}
        speechBoundaryTick={speechBoundaryTick}
        focusIndex={focusIndex}
        theme={theme}
        graphicsQuality={graphicsQuality}
        accent={atlasAccent}
        motionIntensity={atlasMotionIntensity}
      />
    );
  }

  return (
    <MentorPointCloud
      reducedMotion={reducedMotion}
      mentorState={mentorState}
      micLevel={micLevel}
      speechBoundaryTick={speechBoundaryTick}
      focusIndex={focusIndex}
      theme={theme}
      graphicsQuality={graphicsQuality}
      onParticleCountChange={onParticleCountChange}
    />
  );
}
