"use client";

import { Icon } from "@/components/Icon";
import { OCCASION_EXAMPLES, type OccasionExample } from "@/lib/plan/examples";
import { CHIP_TEXT, LABEL } from "./styles";

/** Tap to write a full sentence into the occasion box. It never submits. */
export function ExampleChips({ onPick }: { onPick: (example: OccasionExample) => void }) {
  return (
    <div role="group" aria-label="Examples">
      <p className={LABEL}>Or start from an example</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {OCCASION_EXAMPLES.map((example) => (
          <button
            key={example.id}
            type="button"
            onClick={() => onPick(example)}
            className={`press inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-paper px-2.5 ${CHIP_TEXT} text-ink transition-colors hover:border-red/40 hover:bg-cream`}
          >
            <Icon name={example.icon} size={16} className="flex-none text-red" />
            {example.label}
          </button>
        ))}
      </div>
    </div>
  );
}
