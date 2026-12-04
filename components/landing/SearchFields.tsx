"use client";

import { CalendarDays, Minus, Plus, Users, Wallet } from "lucide-react";
import { useState } from "react";
import { BUDGET_OPTIONS, labelOf, whenLabel, whenOptions, whenTileValue, WHO_OPTIONS } from "@/lib/plan/options";
import type { PlanContext } from "@/lib/plan/types";
import type { CityId } from "@/lib/plan/cities";
import { CityPicker } from "./CityPicker";
import { OptionList } from "./OptionList";
import { SelectField } from "./SelectField";

const MAX_SIZE = 20;

interface SearchFieldsProps {
  city: CityId;
  context: PlanContext;
  onCity: (id: CityId) => void;
  onContext: (next: PlanContext) => void;
}

function whoText(c: PlanContext): string | null {
  const who = labelOf(WHO_OPTIONS, c.who);
  if (who && c.size) return `${who} · ${c.size}`;
  if (c.size) return `${c.size} ${c.size === 1 ? "person" : "people"}`;
  return who;
}

function SizeStepper({ value, onChange }: { value: number | null; onChange: (v: number) => void }) {
  const n = value ?? 2;
  const button = "press grid size-9 place-items-center rounded-full border border-line text-red transition-colors hover:border-red disabled:opacity-40";
  return (
    <div className="mt-1 flex items-center justify-between border-t border-line px-2.5 pb-1 pt-3">
      <span className="text-sm font-medium text-ink">How many people</span>
      <div className="flex items-center gap-3">
        <button type="button" aria-label="Fewer people" disabled={n <= 1} onClick={() => onChange(Math.max(1, n - 1))} className={button}>
          <Minus size={16} strokeWidth={1.5} aria-hidden="true" />
        </button>
        <output className="w-6 text-center text-base font-semibold text-ink" aria-live="polite">
          {value ?? "–"}
        </output>
        <button type="button" aria-label="More people" disabled={n >= MAX_SIZE} onClick={() => onChange(Math.min(MAX_SIZE, n + 1))} className={button}>
          <Plus size={16} strokeWidth={1.5} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

/** The first row of the search card: where, who, when and budget. */
export function SearchFields({ city, context, onCity, onContext }: SearchFieldsProps) {
  const [now] = useState(() => new Date());
  const set = <K extends keyof PlanContext>(key: K, value: PlanContext[K]) => onContext({ ...context, [key]: value });
  const cell = "border-line [&:nth-child(odd)]:border-r sm:border-r sm:last:border-r-0 [&:nth-child(-n+2)]:border-b sm:[&:nth-child(-n+2)]:border-b-0";

  return (
    <div className="grid grid-cols-2 rounded-[20px] border border-line bg-paper sm:grid-cols-4">
      <CityPicker value={city} onChange={onCity} className={cell} />
      <SelectField label="Who" icon={Users} value={whoText(context)} placeholder="Add" ariaLabel="Who is coming" panelLabel="Who is coming" align="right" className={cell}>
        {() => (
          <>
            <OptionList label="Who is coming" options={WHO_OPTIONS} value={context.who} onPick={(v) => set("who", v)} />
            <SizeStepper value={context.size} onChange={(v) => set("size", v)} />
          </>
        )}
      </SelectField>
      <SelectField label="When" icon={CalendarDays} value={whenLabel(context.when)} placeholder="Any time" ariaLabel="When" panelLabel="When" className={cell}>
        {(close) => (
          <OptionList
            label="When"
            options={whenOptions(now)}
            value={whenTileValue(context.when, now)}
            onPick={(v) => {
              set("when", v);
              close();
            }}
          />
        )}
      </SelectField>
      <SelectField label="Budget" icon={Wallet} value={labelOf(BUDGET_OPTIONS, context.budget)} placeholder="Any" ariaLabel="Budget" panelLabel="Budget per person" align="right" className={cell}>
        {(close) => (
          <OptionList
            label="Budget per person"
            options={BUDGET_OPTIONS}
            value={context.budget}
            onPick={(v) => {
              onContext({ ...context, budget: v, budgetChf: null });
              close();
            }}
          />
        )}
      </SelectField>
    </div>
  );
}
