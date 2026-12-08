import { UserRound } from "lucide-react";
import type { FeedbackShown } from "@/lib/feedback";

/** "What guests say": cards with a photo spot, name, age and quote. Renders nothing when there is nothing to show. */
export function GuestFeedback({ shown }: { shown: FeedbackShown }) {
  if (shown.entries.length === 0) return null;
  return (
    <section aria-labelledby="guest-feedback" className="mx-auto mt-20 max-w-[960px]">
      <h2 id="guest-feedback" className="t-heading">
        What guests say
      </h2>
      <ul className="mt-6 grid gap-4 text-left sm:grid-cols-3">
        {shown.entries.map((entry, index) => (
          <li key={`${entry.name}-${index}`} className="rounded-xl border border-line bg-paper p-5">
            <div className="flex items-center gap-3">
              <span className="grid size-11 flex-none place-items-center rounded-full bg-red-soft text-red" aria-hidden="true">
                <UserRound size={20} strokeWidth={1.5} />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink">{entry.name}</p>
                {entry.age !== null && <p className="text-xs text-muted">{entry.age}</p>}
              </div>
              {shown.isExample && <span className="ml-auto rounded-full border border-line px-2 py-0.5 text-[11px] text-muted">Example</span>}
            </div>
            <blockquote className="mt-4 text-[15px] leading-relaxed text-ink">&ldquo;{entry.quote}&rdquo;</blockquote>
          </li>
        ))}
      </ul>
    </section>
  );
}
