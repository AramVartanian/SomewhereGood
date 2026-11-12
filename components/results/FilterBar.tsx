"use client";

import Link from "next/link";
import { BUDGET_OPTIONS, DISTANCE_OPTIONS, ENERGY_OPTIONS, WHEN_OPTIONS, WHO_OPTIONS } from "@/lib/plan/options";
import type { PlanContext } from "@/lib/plan/types";
import { PillSelect } from "@/components/ui/PillSelect";

interface FilterBarProps {
  context: PlanContext;
  disabled: boolean;
  onChange: (next: PlanContext, changedLabel: string) => void;
}

/** Changing a filter re-runs the plan with the same request. */
export function FilterBar({ context, disabled, onChange }: FilterBarProps) {
  const set = <K extends keyof PlanContext>(key: K, label: string) => (value: PlanContext[K]) =>
    onChange({ ...context, [key]: value }, label);

  return (
    <fieldset
      disabled={disabled}
      className="sticky top-0 z-10 -mx-5 mt-4 flex min-w-0 gap-2 overflow-x-auto border-b border-line bg-cream px-5 py-2.5 disabled:opacity-60 [&::-webkit-scrollbar]:hidden"
    >
      <legend className="sr-only">Adjust your plan</legend>
      <PillSelect label="With" placeholder="Who" options={WHO_OPTIONS} value={context.who} onChange={set("who", "group")} />
      <PillSelect label="Budget" placeholder="Budget" options={BUDGET_OPTIONS} value={context.budget} onChange={set("budget", "budget")} />
      <PillSelect label="When" placeholder="When" options={WHEN_OPTIONS} value={context.when} onChange={set("when", "day")} />
      <PillSelect label="Distance" placeholder="Distance" options={DISTANCE_OPTIONS} value={context.distance} onChange={set("distance", "distance")} />
      <PillSelect label="Energy" placeholder="Energy" options={ENERGY_OPTIONS} value={context.energy} onChange={set("energy", "energy level")} />
      <Link href="/" className="shrink-0 rounded-full border border-red px-3.5 py-2 text-sm text-red hover:bg-red-soft">
        New search
      </Link>
    </fieldset>
  );
}
