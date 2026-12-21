"use client";

import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import { Icon } from "@/components/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { BUDGET_OPTIONS, DISTANCE_OPTIONS, ENERGY_OPTIONS, whenOptions, whenTileValue, WHO_OPTIONS, type Option } from "@/lib/plan/options";
import type { PlanContext } from "@/lib/plan/types";

export { summarizeContext } from "@/lib/plan/summary";

const MAX_SIZE = 20;

interface TilesProps<V extends string> {
  label: string;
  options: Option<V>[];
  value: V | null;
  onChange: (v: V | null) => void;
  /** A quiet line between the label and the tiles. */
  note?: string | null;
}

function Tiles<V extends string>({ label, options, value, onChange, note }: TilesProps<V>) {
  return (
    <fieldset className="mb-5">
      <legend className="mb-2 text-sm font-semibold text-ink">{label}</legend>
      {note && <p className="-mt-1 mb-2 text-sm text-muted">{note}</p>}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {options.map((o) => {
          const selected = value === o.value;
          return (
            <button
              key={o.value}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(selected ? null : o.value)}
              className={`flex items-center gap-2.5 rounded-control border-[1.5px] px-3 py-3 text-left text-sm transition ${
                selected ? "border-red bg-red-soft text-ink" : "border-line bg-paper hover:border-[#D4B8B2]"
              }`}
            >
              <Icon name={o.icon} size={22} className="flex-none text-red" />
              <span>
                {o.label}
                {o.hint && <small className="block text-xs text-muted">{o.hint}</small>}
              </span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

function SizeStepper({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  const n = value ?? 2;
  return (
    <fieldset className="mb-5">
      <legend className="mb-2 text-sm font-semibold text-ink">How many people</legend>
      <div className="flex items-center gap-4">
        <button type="button" aria-label="Fewer people" onClick={() => onChange(Math.max(1, n - 1))} className="grid size-11 place-items-center rounded-control border-[1.5px] border-red text-red">
          <Minus size={20} strokeWidth={1.5} aria-hidden="true" />
        </button>
        <output className="min-w-12 text-center text-base font-semibold text-ink" aria-live="polite">
          {value ?? "–"}
        </output>
        <button type="button" aria-label="More people" onClick={() => onChange(Math.min(MAX_SIZE, n + 1))} className="grid size-11 place-items-center rounded-control border-[1.5px] border-red text-red">
          <Plus size={20} strokeWidth={1.5} aria-hidden="true" />
        </button>
      </div>
    </fieldset>
  );
}

interface ContextPickerProps {
  open: boolean;
  initial: PlanContext;
  title?: string;
  applyLabel: string;
  /** Hide distance and energy on the landing page to keep it light. */
  compact?: boolean;
  /** The plan city's time zone, so "today" is the day there. */
  timeZone?: string;
  onClose: () => void;
  onApply: (next: PlanContext) => void;
}

export function ContextPicker({ open, initial, title = "Your plan settings", applyLabel, compact = false, timeZone, onClose, onApply }: ContextPickerProps) {
  const [draft, setDraft] = useState<PlanContext>(initial);
  const [lastInitial, setLastInitial] = useState(initial);
  if (initial !== lastInitial) {
    setLastInitial(initial);
    setDraft(initial);
  }
  const [now] = useState(() => new Date());
  const set = <K extends keyof PlanContext>(key: K) => (value: PlanContext[K]) => setDraft((d) => ({ ...d, [key]: value }));

  return (
    <Sheet
      open={open}
      title={title}
      onClose={onClose}
      footer={
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setDraft({ who: null, size: null, budget: null, budgetChf: null, when: null, distance: null, energy: null })}
            className="text-sm text-muted hover:text-red"
          >
            Clear all
          </button>
          <button type="button" onClick={() => onApply(draft)} className="rounded-control bg-red px-6 py-3 font-semibold text-white hover:bg-red-dark">
            {applyLabel}
          </button>
        </div>
      }
    >
      <Tiles label="Who's coming" options={WHO_OPTIONS} value={draft.who} onChange={set("who")} />
      <SizeStepper value={draft.size} onChange={set("size")} />
      <Tiles label="When" options={whenOptions(now, timeZone)} value={whenTileValue(draft.when, now, timeZone)} onChange={set("when")} />
      <Tiles
        label="Budget per person"
        options={BUDGET_OPTIONS}
        // A typed amount wins; the buckets stay usable and picking one replaces it.
        value={draft.budgetChf ? null : draft.budget}
        note={draft.budgetChf ? `You said about CHF ${draft.budgetChf} each` : null}
        onChange={(budget) => setDraft((d) => ({ ...d, budget, budgetChf: null }))}
      />
      {!compact && <Tiles label="How far" options={DISTANCE_OPTIONS} value={draft.distance} onChange={set("distance")} />}
      {!compact && <Tiles label="Energy" options={ENERGY_OPTIONS} value={draft.energy} onChange={set("energy")} />}
    </Sheet>
  );
}
