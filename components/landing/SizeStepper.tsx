"use client";

import { Minus, Plus } from "lucide-react";
import { MAX_SIZE, MIN_SIZE } from "@/lib/plan/infer";

const BUTTON = "press grid size-11 place-items-center rounded-full border border-line text-red transition-colors hover:border-red disabled:opacity-40";

/** How many people, with a plus and minus. Empty means "not set". */
export function SizeStepper({ value, onChange }: { value: number | null; onChange: (v: number) => void }) {
  const current = value ?? MIN_SIZE;
  return (
    <div className="mt-1 flex items-center justify-between border-t border-line px-2.5 pt-3">
      <span className="text-sm font-medium text-ink">How many people</span>
      <div className="flex items-center gap-2">
        <button type="button" aria-label="Fewer people" disabled={value === null || current <= MIN_SIZE} onClick={() => onChange(Math.max(MIN_SIZE, current - 1))} className={BUTTON}>
          <Minus size={16} strokeWidth={1.5} aria-hidden="true" />
        </button>
        <output className="w-6 text-center text-base font-semibold text-ink" aria-live="polite">
          {value ?? "–"}
        </output>
        <button type="button" aria-label="More people" disabled={current >= MAX_SIZE} onClick={() => onChange(value === null ? MIN_SIZE + 1 : Math.min(MAX_SIZE, current + 1))} className={BUTTON}>
          <Plus size={16} strokeWidth={1.5} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
