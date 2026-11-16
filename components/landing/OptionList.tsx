"use client";

import { Check } from "lucide-react";
import { Icon } from "@/components/Icon";
import type { Option } from "@/lib/plan/options";

interface OptionListProps<V extends string> {
  label: string;
  options: Option<V>[];
  value: V | null;
  /** Tapping the chosen option again clears it. */
  onPick: (value: V | null) => void;
}

/** Choices with a pictogram, a label and an optional hint. */
export function OptionList<V extends string>({ label, options, value, onPick }: OptionListProps<V>) {
  return (
    <div role="listbox" aria-label={label} className="flex flex-col gap-0.5">
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="option"
            aria-selected={selected}
            onClick={() => onPick(selected ? null : o.value)}
            className={`flex w-full items-center gap-3 rounded-2xl px-2.5 py-2 text-left transition-colors ${selected ? "bg-red-soft" : "hover:bg-cream"}`}
          >
            <span className={`grid size-9 flex-none place-items-center rounded-full ${selected ? "bg-red text-paper" : "bg-red-soft text-red"}`}>
              <Icon name={o.icon} size={18} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-ink">{o.label}</span>
              {o.hint && <span className="block text-xs text-muted">{o.hint}</span>}
            </span>
            {selected && <Check size={16} strokeWidth={1.5} className="flex-none text-red" aria-hidden="true" />}
          </button>
        );
      })}
    </div>
  );
}
