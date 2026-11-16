"use client";

import { Icon } from "@/components/Icon";
import { OCCASION_EXAMPLES, type OccasionExample } from "@/lib/plan/examples";

/** Tap to write a full sentence into the occasion box. It never submits. */
export function ExampleChips({ onPick }: { onPick: (example: OccasionExample) => void }) {
  return (
    <div role="group" aria-label="Examples" className="pt-3">
      <p className="text-xs font-medium text-muted">Or start from an example</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {OCCASION_EXAMPLES.map((example) => (
          <button
            key={example.id}
            type="button"
            onClick={() => onPick(example)}
            className="press inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-paper px-3.5 text-sm font-medium text-ink transition-colors hover:border-red/40 hover:bg-cream"
          >
            <Icon name={example.icon} size={16} className="flex-none text-red" />
            {example.label}
          </button>
        ))}
      </div>
    </div>
  );
}
