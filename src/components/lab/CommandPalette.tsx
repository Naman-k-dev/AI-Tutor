"use client";

import React, { useEffect, useRef } from "react";
import { X } from "lucide-react";

export interface CommandPaletteAction {
  id: string;
  label: string;
  description?: string;
  shortcut?: string;
  disabled?: boolean;
  onSelect: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  actions: CommandPaletteAction[];
  onClose: () => void;
}

export function CommandPalette({
  open,
  actions,
  onClose,
}: CommandPaletteProps) {
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 p-4 pt-20"
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded border border-[var(--mw-outline)] bg-[var(--mw-surface-container)] p-4 text-[var(--mw-on-surface)] shadow-xl">
        <div className="flex items-center justify-between border-b border-[var(--mw-outline-variant)] pb-2.5">
          <span className="font-mono-num text-xs uppercase tracking-wider text-[var(--mw-secondary)]">
            Command Palette
          </span>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="cursor-pointer rounded border border-[var(--mw-outline-variant)] p-1 text-[var(--mw-on-surface-muted)] hover:text-[var(--mw-on-surface)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <ul className="mt-2.5 flex flex-col gap-1">
          {actions.map((act) => (
            <li key={act.id}>
              <button
                type="button"
                disabled={act.disabled}
                onClick={() => {
                  if (act.disabled) return;
                  act.onSelect();
                  onClose();
                }}
                className="flex w-full cursor-pointer items-center justify-between gap-3 rounded border border-transparent px-3 py-2 text-left text-xs text-[var(--mw-on-surface)] hover:border-[var(--mw-outline-variant)] hover:bg-[var(--mw-surface-high)] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <span className="flex flex-col">
                  <span>{act.label}</span>
                  {act.description && (
                    <span className="text-[11px] text-[var(--mw-on-surface-muted)]">
                      {act.description}
                    </span>
                  )}
                </span>
                {act.shortcut && (
                  <span className="font-mono-num shrink-0 text-[11px] text-[var(--mw-on-surface-muted)]">
                    {act.shortcut}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
