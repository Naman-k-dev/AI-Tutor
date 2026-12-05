"use client";

import React, { useState } from "react";
import { Plus, Trash2 } from "lucide-react";

export interface TraceIterationRow {
  id: number;
  mid: string;
  value: string;
  comparison: "lt" | "gt" | "eq";
  nextLow: string;
  nextHigh: string;
}

export interface StructuredTraceData {
  initialLow: string;
  initialHigh: string;
  iterations: TraceIterationRow[];
  finalIndex: string;
  inspectedCount: string;
}

export function createEmptyStructuredTrace(): StructuredTraceData {
  return {
    initialLow: "",
    initialHigh: "",
    iterations: [
      {
        id: 1,
        mid: "",
        value: "",
        comparison: "lt",
        nextLow: "",
        nextHigh: "",
      },
    ],
    finalIndex: "",
    inspectedCount: "",
  };
}

export function convertStructuredTraceToText(data: StructuredTraceData): string {
  const parts: string[] = [];
  if (data.initialLow.trim() || data.initialHigh.trim()) {
    parts.push(
      `Initial bounds: low = ${data.initialLow.trim() || "?"}, high = ${data.initialHigh.trim() || "?"}.`
    );
  }
  data.iterations.forEach((row, idx) => {
    if (
      row.mid.trim() ||
      row.value.trim() ||
      row.nextLow.trim() ||
      row.nextHigh.trim()
    ) {
      const cmp =
        row.comparison === "lt"
          ? "< target"
          : row.comparison === "gt"
            ? "> target"
            : "== target";
      const updateDesc =
        row.comparison === "eq"
          ? "target found"
          : `update low = ${row.nextLow.trim() || "?"}, high = ${row.nextHigh.trim() || "?"}`;
      parts.push(
        `Iteration ${idx + 1}: mid = ${row.mid.trim() || "?"}, value = ${row.value.trim() || "?"} (${cmp}), ${updateDesc}.`
      );
    }
  });
  if (data.finalIndex.trim()) {
    parts.push(`Final target index: ${data.finalIndex.trim()}.`);
  }
  if (data.inspectedCount.trim()) {
    parts.push(`Middle elements inspected: ${data.inspectedCount.trim()}.`);
  }
  return parts.join(" ");
}

interface StructuredTraceBuilderProps {
  disabled: boolean;
  onApplyToComposer: (explanation: string) => void;
}

export function StructuredTraceBuilder({
  disabled,
  onApplyToComposer,
}: StructuredTraceBuilderProps) {
  const [trace, setTrace] = useState<StructuredTraceData>(() =>
    createEmptyStructuredTrace()
  );

  const addIteration = () => {
    setTrace((prev) => ({
      ...prev,
      iterations: [
        ...prev.iterations,
        {
          id: (prev.iterations.at(-1)?.id ?? 0) + 1,
          mid: "",
          value: "",
          comparison: "lt",
          nextLow: "",
          nextHigh: "",
        },
      ],
    }));
  };

  const removeIteration = (id: number) => {
    setTrace((prev) => ({
      ...prev,
      iterations:
        prev.iterations.length > 1
          ? prev.iterations.filter((r) => r.id !== id)
          : prev.iterations,
    }));
  };

  const updateRow = (
    id: number,
    patch: Partial<Omit<TraceIterationRow, "id">>
  ) => {
    setTrace((prev) => ({
      ...prev,
      iterations: prev.iterations.map((r) =>
        r.id === id ? { ...r, ...patch } : r
      ),
    }));
  };

  const inputClass =
    "w-full rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface)] px-2 py-1 font-mono-num text-xs text-[var(--mw-on-surface)] focus:border-[var(--mw-primary)] focus:outline-none disabled:opacity-50";

  return (
    <div className="flex flex-col gap-3 rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface-container)] p-3 text-xs">
      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1">
          <span className="text-[11px] text-[var(--mw-on-surface-muted)]">
            Proposed initial low
          </span>
          <input
            type="text"
            inputMode="numeric"
            disabled={disabled}
            value={trace.initialLow}
            onChange={(e) =>
              setTrace((p) => ({ ...p, initialLow: e.target.value }))
            }
            placeholder="e.g. index"
            className={inputClass}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[11px] text-[var(--mw-on-surface-muted)]">
            Proposed initial high
          </span>
          <input
            type="text"
            inputMode="numeric"
            disabled={disabled}
            value={trace.initialHigh}
            onChange={(e) =>
              setTrace((p) => ({ ...p, initialHigh: e.target.value }))
            }
            placeholder="e.g. index"
            className={inputClass}
          />
        </label>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="font-mono-num text-[11px] uppercase tracking-wider text-[var(--mw-on-surface-muted)]">
            Iterations
          </span>
          <button
            type="button"
            disabled={disabled || trace.iterations.length >= 8}
            onClick={addIteration}
            className="inline-flex cursor-pointer items-center gap-1 rounded border border-[var(--mw-outline-variant)] px-2 py-0.5 text-[11px] text-[var(--mw-on-surface)] hover:bg-[var(--mw-surface-high)] disabled:opacity-40"
          >
            <Plus className="h-3 w-3" />
            Add Row
          </button>
        </div>

        {trace.iterations.map((row, idx) => (
          <div
            key={row.id}
            className="grid grid-cols-2 gap-1.5 rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface-low)] p-2 sm:grid-cols-6 sm:items-end"
          >
            <label className="flex flex-col gap-0.5">
              <span className="text-[10px] text-[var(--mw-on-surface-muted)]">
                #{idx + 1} Mid
              </span>
              <input
                type="text"
                inputMode="numeric"
                disabled={disabled}
                value={row.mid}
                onChange={(e) => updateRow(row.id, { mid: e.target.value })}
                className={inputClass}
              />
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="text-[10px] text-[var(--mw-on-surface-muted)]">
                Value
              </span>
              <input
                type="text"
                inputMode="numeric"
                disabled={disabled}
                value={row.value}
                onChange={(e) => updateRow(row.id, { value: e.target.value })}
                className={inputClass}
              />
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="text-[10px] text-[var(--mw-on-surface-muted)]">
                Compare
              </span>
              <select
                disabled={disabled}
                value={row.comparison}
                onChange={(e) =>
                  updateRow(row.id, {
                    comparison: e.target.value as "lt" | "gt" | "eq",
                  })
                }
                className={inputClass}
              >
                <option value="lt">&lt; 31</option>
                <option value="gt">&gt; 31</option>
                <option value="eq">== 31</option>
              </select>
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="text-[10px] text-[var(--mw-on-surface-muted)]">
                Next low
              </span>
              <input
                type="text"
                inputMode="numeric"
                disabled={disabled}
                value={row.nextLow}
                onChange={(e) => updateRow(row.id, { nextLow: e.target.value })}
                className={inputClass}
              />
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="text-[10px] text-[var(--mw-on-surface-muted)]">
                Next high
              </span>
              <input
                type="text"
                inputMode="numeric"
                disabled={disabled}
                value={row.nextHigh}
                onChange={(e) =>
                  updateRow(row.id, { nextHigh: e.target.value })
                }
                className={inputClass}
              />
            </label>
            <button
              type="button"
              disabled={disabled || trace.iterations.length <= 1}
              onClick={() => removeIteration(row.id)}
              aria-label={`Remove iteration ${idx + 1}`}
              className="inline-flex h-7 cursor-pointer items-center justify-center rounded border border-[var(--mw-outline-variant)] text-[var(--mw-on-surface-muted)] hover:text-[var(--mw-on-surface)] disabled:opacity-35"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1">
          <span className="text-[11px] text-[var(--mw-on-surface-muted)]">
            Proposed final index
          </span>
          <input
            type="text"
            inputMode="numeric"
            disabled={disabled}
            value={trace.finalIndex}
            onChange={(e) =>
              setTrace((p) => ({ ...p, finalIndex: e.target.value }))
            }
            className={inputClass}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[11px] text-[var(--mw-on-surface-muted)]">
            Middle elements inspected
          </span>
          <input
            type="text"
            inputMode="numeric"
            disabled={disabled}
            value={trace.inspectedCount}
            onChange={(e) =>
              setTrace((p) => ({ ...p, inspectedCount: e.target.value }))
            }
            className={inputClass}
          />
        </label>
      </div>

      <div className="flex items-center justify-between gap-2 pt-1">
        <span className="text-[11px] text-[var(--mw-on-surface-muted)]">
          Generates editable explanation text — nothing is checked until submit.
        </span>
        <button
          type="button"
          disabled={disabled}
          onClick={() => onApplyToComposer(convertStructuredTraceToText(trace))}
          className="cursor-pointer rounded border border-[var(--mw-outline)] bg-[var(--mw-surface)] px-3 py-1 font-medium text-[var(--mw-on-surface)] hover:bg-[var(--mw-surface-high)] disabled:opacity-40"
        >
          Apply to Explanation
        </button>
      </div>
    </div>
  );
}
