"use client";

import React, { useState } from "react";
import { CONCEPT_CARD } from "@/lib/concept-card";
import {
  CHECKPOINT_IDS,
  CHECKPOINT_STATUS_LABELS,
  MISCONCEPTION_LABELS,
  type CheckpointId,
  type TutorPublicState,
} from "@/lib/tutor-schemas";

interface ReasoningUniverseProps {
  tutorState: TutorPublicState | null;
}

const NODE_COORDS: Record<CheckpointId, { x: number; y: number; short: string }> = {
  initial_bounds: { x: 64, y: 40, short: "Bounds" },
  mid_trace: { x: 182, y: 40, short: "Mids" },
  boundary_updates: { x: 300, y: 40, short: "Updates" },
  final_index: { x: 418, y: 40, short: "Index" },
  inspection_count: { x: 536, y: 40, short: "Count" },
};

export function ReasoningUniverse({ tutorState }: ReasoningUniverseProps) {
  const [selectedNode, setSelectedNode] = useState<CheckpointId | null>(null);
  const labelMap = new Map(
    CONCEPT_CARD.requiredExplanations.map((c) => [c.id, c.label])
  );

  const states = tutorState?.checkpointStates;
  const isCompleted = Boolean(tutorState?.completed);

  const getStatus = (id: CheckpointId) => {
    if (states?.[id]) return states[id];
    if (tutorState?.demonstratedCheckpoints.includes(id)) {
      return { status: "demonstrated" as const, evidenceQuote: null, misconception: null };
    }
    if (!tutorState || tutorState.turnCount === 0) {
      return { status: "awaiting_evidence" as const, evidenceQuote: null, misconception: null };
    }
    return { status: "incomplete" as const, evidenceQuote: null, misconception: null };
  };

  const selectedState = selectedNode ? getStatus(selectedNode) : null;
  const selectedWasCorrected =
    selectedNode &&
    selectedState?.misconception === null &&
    !tutorState?.solutionRevealed &&
    (tutorState?.correctedMisconceptions?.length ?? 0) > 0;

  return (
    <section
      aria-label="Reasoning Universe Learner-Evidence Graph"
      className="flex flex-col gap-2.5 rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface-container)] p-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono-num text-[11px] font-medium uppercase tracking-wider text-[var(--mw-on-surface-variant)]">
          Reasoning Universe · Learner-Evidence Graph
        </span>
        <span className="font-mono-num text-[11px] text-[var(--mw-on-surface-muted)]">
          {tutorState?.demonstratedCheckpoints.length ?? 0}/5 demonstrated
        </span>
      </div>

      {/* Connected 5-Node Dependency Graph */}
      <div className="relative w-full overflow-x-auto">
        <div className="min-w-[460px]">
          <svg
            viewBox="0 0 600 88"
            className="h-20 w-full"
            role="img"
            aria-label="Connected checkpoints: Initial Bounds to Midpoints to Boundary Updates to Target Index to Inspection Count"
          >
            {CHECKPOINT_IDS.slice(0, -1).map((fromId, idx) => {
              const toId = CHECKPOINT_IDS[idx + 1]!;
              const from = NODE_COORDS[fromId];
              const to = NODE_COORDS[toId];
              const bothDemo =
                getStatus(fromId).status === "demonstrated" &&
                getStatus(toId).status === "demonstrated";
              return (
                <line
                  key={`${fromId}-${toId}`}
                  x1={from.x + 24}
                  y1={from.y}
                  x2={to.x - 24}
                  y2={to.y}
                  stroke={
                    bothDemo ? "var(--mw-secondary)" : "var(--mw-outline-variant)"
                  }
                  strokeWidth={bothDemo ? 2.2 : 1.4}
                  strokeDasharray={bothDemo ? undefined : "4 3"}
                />
              );
            })}

            {CHECKPOINT_IDS.map((cpId) => {
              const coord = NODE_COORDS[cpId];
              const st = getStatus(cpId).status;
              const isSelected = selectedNode === cpId;
              const fill =
                st === "demonstrated"
                  ? "var(--mw-primary-container)"
                  : st === "incorrect" || st === "contradicted"
                    ? "var(--mw-error-bg)"
                    : "var(--mw-surface)";
              const stroke =
                st === "demonstrated"
                  ? "var(--mw-secondary)"
                  : st === "incorrect" || st === "contradicted"
                    ? "var(--mw-error-fg)"
                    : "var(--mw-outline)";

              return (
                <g
                  key={cpId}
                  onClick={() =>
                    setSelectedNode((prev) => (prev === cpId ? null : cpId))
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedNode((prev) => (prev === cpId ? null : cpId));
                    }
                  }}
                  tabIndex={0}
                  role="button"
                  aria-pressed={isSelected}
                  aria-label={`${labelMap.get(cpId) ?? cpId}: ${CHECKPOINT_STATUS_LABELS[st]}`}
                  className="cursor-pointer focus:outline-none"
                >
                  <circle
                    cx={coord.x}
                    cy={coord.y}
                    r={isSelected ? 23 : 21}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={isSelected ? 2.4 : 1.5}
                  />
                  <text
                    x={coord.x}
                    y={coord.y + 3.5}
                    textAnchor="middle"
                    fontSize="10"
                    fill="var(--mw-on-surface)"
                    className="font-mono-num"
                  >
                    {coord.short}
                  </text>
                  <text
                    x={coord.x}
                    y={78}
                    textAnchor="middle"
                    fontSize="9"
                    fill="var(--mw-on-surface-muted)"
                    className="font-mono-num"
                  >
                    {st === "awaiting_evidence"
                      ? "Awaiting"
                      : CHECKPOINT_STATUS_LABELS[st]}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Authoritative Node Inspector (Zero uncounted hints during active learning) */}
      {selectedNode && selectedState && (
        <div className="flex flex-col gap-1 rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface)] px-3 py-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium text-[var(--mw-on-surface)]">
              {labelMap.get(selectedNode) ?? selectedNode}
            </span>
            <span className="font-mono-num text-[11px] text-[var(--mw-secondary)]">
              {CHECKPOINT_STATUS_LABELS[selectedState.status]}
            </span>
          </div>

          {!isCompleted ? (
            <p className="text-[11px] text-[var(--mw-on-surface-muted)]">
              {selectedState.status === "demonstrated"
                ? "Verified from your submitted explanation in this run."
                : "Detailed corrective breakdown is deferred until completion to preserve Socratic discovery."}
            </p>
          ) : (
            <div className="flex flex-col gap-1 text-[11px] text-[var(--mw-on-surface-muted)]">
              {selectedState.evidenceQuote && (
                <span>
                  Learner evidence: &ldquo;{selectedState.evidenceQuote}&rdquo;
                </span>
              )}
              {selectedState.misconception && (
                <span className="text-[var(--mw-error-fg)]">
                  Unresolved misconception:{" "}
                  {MISCONCEPTION_LABELS[selectedState.misconception]}
                </span>
              )}
              {selectedWasCorrected && (
                <span className="text-[var(--mw-success)]">
                  Previously observed misconception was independently corrected before completion.
                </span>
              )}
              {!selectedState.evidenceQuote && !selectedState.misconception && (
                <span>
                  {tutorState?.solutionRevealed
                    ? "Not independently demonstrated prior to worked-solution reveal."
                    : "No additional node evidence recorded."}
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
