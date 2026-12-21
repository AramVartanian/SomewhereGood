"use client";

import { Minus, Plus } from "lucide-react";
import { Icon } from "@/components/Icon";
import type { Option } from "@/lib/plan/options";
import { DESKTOP_GRID, desktopColumns } from "./gridLayout";

const MIN_SIZE = 1;
const MAX_SIZE = 20;
const MAX_CUSTOM_LENGTH = 120;

/**
 * Equal tiles across the full width: two columns on a phone, two or three on larger screens.
 * A lone last tile on a phone spans the row, so it never sits orphaned.
 */
export function OptionGrid({ count, children }: { count: number; children: React.ReactNode }) {
  return (
    <div
      className={`grid auto-rows-fr grid-cols-2 gap-2.5 sm:gap-3 ${DESKTOP_GRID[desktopColumns(count)]} [&>*:last-child:nth-child(odd)]:col-span-2 sm:[&>*:last-child:nth-child(odd)]:col-span-1`}
    >
      {children}
    </div>
  );
}

/** Icon above the label, both centred on one axis, so every tile reads centred whatever the label length. */
export function OptionButton({ option, selected, onClick }: { option: Option<string>; selected: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`press flex min-h-[96px] flex-col items-center justify-center gap-2 rounded-control border-[1.5px] p-4 text-center text-base font-medium transition-colors ${
        selected ? "border-red bg-red-soft" : "border-line bg-paper hover:border-red/40"
      }`}
    >
      <Icon name={option.icon} size={26} className="flex-none text-red" />
      <span>
        {option.label}
        {option.hint && <small className="mt-0.5 block text-sm font-normal text-muted">{option.hint}</small>}
      </span>
    </button>
  );
}

interface CustomFieldProps {
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
}

export function CustomField({ value, placeholder, onChange, onSubmit }: CustomFieldProps) {
  return (
    <div className="mt-4">
      <label htmlFor="quiz-custom" className="mb-1.5 block text-sm font-medium text-muted">
        Or in your own words
      </label>
      <input
        id="quiz-custom"
        value={value}
        maxLength={MAX_CUSTOM_LENGTH}
        enterKeyHint="next"
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          onSubmit();
        }}
        placeholder={placeholder}
        className="min-h-12 w-full rounded-control border-[1.5px] border-line bg-paper px-4 py-3 text-base placeholder:italic placeholder:text-muted focus:border-red focus:outline-none"
      />
    </div>
  );
}

const STEP_BUTTON = "press grid size-14 flex-none place-items-center rounded-control border-[1.5px] border-red text-red transition-colors hover:bg-red-soft disabled:opacity-40";

/** The answer itself: a big number in the title face between two round buttons, the word for it underneath. */
export function SizeStepper({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  return (
    <div className="mt-10 flex items-center justify-center gap-6 sm:my-auto sm:gap-8">
      <button type="button" aria-label="Fewer people" disabled={value <= MIN_SIZE} onClick={() => onChange(Math.max(MIN_SIZE, value - 1))} className={STEP_BUTTON}>
        <Minus size={24} strokeWidth={1.5} aria-hidden="true" />
      </button>
      <output className="grid min-w-[112px] justify-items-center text-center" aria-live="polite">
        <span className="t-title tabular-nums lining-nums">{value}</span>
        <span className="text-sm text-muted">{value === 1 ? "person" : "people"}</span>
      </output>
      <button type="button" aria-label="More people" disabled={value >= MAX_SIZE} onClick={() => onChange(Math.min(MAX_SIZE, value + 1))} className={STEP_BUTTON}>
        <Plus size={24} strokeWidth={1.5} aria-hidden="true" />
      </button>
    </div>
  );
}
