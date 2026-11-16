"use client";

import { Minus, Plus } from "lucide-react";
import { groupSizeText } from "@/lib/landing/picker";
import { MAX_SIZE, MIN_SIZE } from "@/lib/plan/infer";
import { LABEL } from "./styles";

const BUTTON = "press grid size-11 flex-none place-items-center rounded-full border border-line text-red transition-colors hover:border-red disabled:opacity-40";

/** The group size as its own section: a big number with its unit, and a plus and minus. Empty means "not set". */
export function SizeStepper({ value, onChange }: { value: number | null; onChange: (v: number) => void }) {
  const current = value ?? MIN_SIZE;
  const { count, unit } = groupSizeText(value);
  return (
    <div role="group" aria-label="Group size" className="mt-2 flex items-center justify-between gap-3 border-t border-line pt-2.5">
      <div>
        <p className={LABEL}>Group size</p>
        <output className="flex items-baseline gap-1.5" aria-live="polite">
          <span className="text-lg font-semibold tabular-nums text-ink">{count}</span>
          <span className="text-sm text-muted">{unit}</span>
        </output>
      </div>
      <div className="flex items-center gap-2">
        <button type="button" aria-label="Fewer people" disabled={value === null || current <= MIN_SIZE} onClick={() => onChange(Math.max(MIN_SIZE, current - 1))} className={BUTTON}>
          <Minus size={16} strokeWidth={1.5} aria-hidden="true" />
        </button>
        <button type="button" aria-label="More people" disabled={current >= MAX_SIZE} onClick={() => onChange(value === null ? MIN_SIZE + 1 : Math.min(MAX_SIZE, current + 1))} className={BUTTON}>
          <Plus size={16} strokeWidth={1.5} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
