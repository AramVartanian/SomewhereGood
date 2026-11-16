"use client";

import { Minus, Plus } from "lucide-react";
import { Icon } from "@/components/Icon";
import type { Option } from "@/lib/plan/options";

const MIN_SIZE = 1;
const MAX_SIZE = 20;
const MAX_CUSTOM_LENGTH = 120;

export function OptionGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-2.5">{children}</div>;
}

export function OptionButton({ option, selected, onClick }: { option: Option<string>; selected: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`press min-h-11 rounded-2xl border-[1.5px] p-4 text-left text-base font-medium transition-colors ${
        selected ? "border-red bg-red-soft" : "border-line bg-paper hover:border-red/40"
      }`}
    >
      <Icon name={option.icon} size={26} className="mb-2 text-red" />
      {option.label}
      {option.hint && <small className="mt-0.5 block text-sm font-normal text-muted">{option.hint}</small>}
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
        className="min-h-12 w-full rounded-2xl border-[1.5px] border-line bg-paper px-4 py-3 text-base focus:border-red focus:outline-none"
      />
    </div>
  );
}

const STEP_BUTTON = "press grid size-12 place-items-center rounded-full border-[1.5px] border-red text-red transition-colors hover:bg-red-soft disabled:opacity-40";

export function SizeStepper({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  return (
    <div className="flex items-center gap-5">
      <button type="button" aria-label="Fewer people" disabled={value <= MIN_SIZE} onClick={() => onChange(Math.max(MIN_SIZE, value - 1))} className={STEP_BUTTON}>
        <Minus size={22} strokeWidth={1.5} aria-hidden="true" />
      </button>
      <output className="min-w-[60px] text-center text-lg font-semibold text-ink" aria-live="polite">
        {value}
      </output>
      <button type="button" aria-label="More people" disabled={value >= MAX_SIZE} onClick={() => onChange(Math.min(MAX_SIZE, value + 1))} className={STEP_BUTTON}>
        <Plus size={22} strokeWidth={1.5} aria-hidden="true" />
      </button>
    </div>
  );
}
