"use client";

import { useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import type { PlanContext } from "@/lib/plan/types";
import { summarizeContext } from "@/lib/plan/summary";
import { ContextPicker } from "./ContextPicker";

interface ContextBarProps {
  context: PlanContext;
  disabled?: boolean;
  applyLabel: string;
  emptyLabel: string;
  compact?: boolean;
  /** The weekday the shown plan is for; the row shows it when the settings point at another day. */
  dayName?: string | null;
  onApply: (next: PlanContext) => void;
}

/** One calm summary line ("Partner · 2 people · Saturday") that opens the picker. */
export function ContextBar({ context, disabled = false, applyLabel, emptyLabel, compact = false, dayName = null, onApply }: ContextBarProps) {
  const [open, setOpen] = useState(false);
  const parts = summarizeContext(context, { dayName });
  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen(true)}
        className="group inline-flex h-10 max-w-full items-center gap-2 rounded-control border border-line bg-paper px-3 text-sm text-ink transition-colors hover:border-red disabled:opacity-50"
      >
        <SlidersHorizontal size={16} strokeWidth={1.5} className="flex-none text-red" aria-hidden="true" />
        <span className="truncate">{parts.length ? parts.join(" · ") : emptyLabel}</span>
        <span className="flex-none font-semibold text-red group-hover:underline">{parts.length ? "Edit" : "Add"}</span>
      </button>
      <ContextPicker
        open={open}
        initial={context}
        applyLabel={applyLabel}
        compact={compact}
        onClose={() => setOpen(false)}
        onApply={(next) => {
          setOpen(false);
          onApply(next);
        }}
      />
    </>
  );
}
