"use client";

import { CalendarDays, Users, Wallet } from "lucide-react";
import type { CityId } from "@/lib/plan/cities";
import { useMemo } from "react";
import { BUDGET_OPTIONS, whenOptions, whenTileValue, WHO_OPTIONS } from "@/lib/plan/options";
import { detailLabels } from "@/lib/plan/summary";
import type { PlanContext } from "@/lib/plan/types";
import { CityPicker } from "./CityPicker";
import { OptionList } from "./OptionList";
import { SelectField } from "./SelectField";
import { SizeStepper } from "./SizeStepper";
import { CAPTION } from "./styles";

interface DetailChipsProps {
  city: CityId;
  context: PlanContext;
  onCity: (id: CityId) => void;
  /** Called with the key the person changed, so later typing never overwrites it. */
  onPick: <K extends keyof PlanContext>(key: K, value: PlanContext[K]) => void;
}

/** The details row: city, who, when and budget as chips that open a picker. */
export function DetailChips({ city, context, onCity, onPick }: DetailChipsProps) {
  const labels = detailLabels(context);
  const who = labels.who ?? "Anyone";
  const when = labels.when ?? "Any time";
  const budget = labels.budget ?? "Any budget";
  const now = useMemo(() => new Date(), []);

  return (
    <div role="group" aria-label="Details we plan for" className="relative flex flex-wrap gap-2">
      <CityPicker value={city} onChange={onCity} />
      <SelectField icon={Users} text={who} filled={labels.who !== null} ariaLabel={`Who: ${who}`} panelLabel="Who is coming">
        {() => (
          <>
            <OptionList label="Who is coming" options={WHO_OPTIONS} value={context.who} onPick={(v) => onPick("who", v)} />
            <SizeStepper value={context.size} onChange={(v) => onPick("size", v)} />
          </>
        )}
      </SelectField>
      <SelectField icon={CalendarDays} text={when} filled={labels.when !== null} ariaLabel={`When: ${when}`} panelLabel="When">
        {(close) => (
          <OptionList
            label="When"
            options={whenOptions(now)}
            value={whenTileValue(context.when, now)}
            onPick={(v) => {
              onPick("when", v);
              close();
            }}
          />
        )}
      </SelectField>
      <SelectField icon={Wallet} text={budget} filled={labels.budget !== null} ariaLabel={`Budget: ${budget}`} panelLabel="Budget per person">
        {(close) => (
          <>
            {context.budgetChf ? <p className={`-mt-1 mb-2 ${CAPTION}`}>You said about CHF {context.budgetChf} each</p> : null}
            <OptionList
              label="Budget per person"
              options={BUDGET_OPTIONS}
              value={context.budget}
              onPick={(v) => {
                onPick("budget", v);
                close();
              }}
            />
          </>
        )}
      </SelectField>
    </div>
  );
}
