import { MapPin, Pointer, Route } from "lucide-react";

const STEPS = [
  { label: "Answer a few taps", icon: Pointer },
  { label: "We find real places", icon: MapPin },
  { label: "Get your plan", icon: Route },
];

/** Three steps in one strip: a few words each, no paragraphs. */
export function HowItWorks() {
  return (
    <section aria-labelledby="how-it-works" className="mx-auto mt-16 max-w-[560px] border-t border-line pt-6">
      <h2 id="how-it-works" className="text-sm font-medium text-muted">
        How it works
      </h2>
      <ol className="mt-5 grid grid-cols-3 gap-3">
        {STEPS.map(({ label, icon: StepIcon }) => (
          <li key={label} className="flex flex-col items-center gap-2.5">
            <span className="grid size-11 place-items-center rounded-full bg-red-soft text-red">
              <StepIcon size={20} strokeWidth={1.5} aria-hidden="true" />
            </span>
            <span className="text-sm font-medium text-ink">{label}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
