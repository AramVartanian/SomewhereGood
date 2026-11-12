"use client";

import { useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import type { PlanContext } from "@/lib/plan/types";
import { ContextPicker, summarizeContext } from "./ContextPicker";

interface ContextBarProps {
  context: PlanContext;
  disabled?: boolean;
  applyLabel: string;
  emptyLabel: string;
  compact?: boolean;
  onApply: (next: PlanContext) => void;
}

/** One calm summary line ("Partner · 2 people · Saturday") that opens the picker. */
export function ContextBar({ context, disabled = false, applyLabel, emptyLabel, compact = false, onApply }: ContextBarProps) {
  const [open, setOpen] = useState(false);
  const parts = summarizeContext(context);
  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen(true)}
        className="group inline-flex max-w-full items-center gap-2.5 rounded-full border border-line bg-paper py-2 pl-3 pr-4 text-sm text-ink transition hover:border-red disabled:opacity-50"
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
