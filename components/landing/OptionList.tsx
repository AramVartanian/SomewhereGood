"use client";

import { Check } from "lucide-react";
import { Icon } from "@/components/Icon";
import type { Option } from "@/lib/plan/options";
import { CAPTION, tileClass } from "./styles";

interface OptionListProps<V extends string> {
  /** Accessible name of the group. The visible title is the panel's. */
  label: string;
  options: Option<V>[];
  value: V | null;
  /** Tapping the chosen option again clears it. */
  onPick: (value: V | null) => void;
}

/** Choices as a two-column grid of tiles: a pictogram, a label and an optional hint. The chosen one shows a check. */
export function OptionList<V extends string>({ label, options, value, onPick }: OptionListProps<V>) {
  return (
    <div role="group" aria-label={label} className="grid grid-cols-2 gap-1.5">
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <button key={o.value} type="button" aria-pressed={selected} onClick={() => onPick(selected ? null : o.value)} className={tileClass(selected)}>
            <span className={`grid size-8 flex-none place-items-center rounded-full ${selected ? "bg-red text-paper" : "bg-red-soft text-red"}`}>
              {selected ? <Check size={16} strokeWidth={1.5} aria-hidden="true" /> : <Icon name={o.icon} size={16} />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block">{o.label}</span>
              {o.hint && <span className={`block font-normal ${CAPTION}`}>{o.hint}</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}
