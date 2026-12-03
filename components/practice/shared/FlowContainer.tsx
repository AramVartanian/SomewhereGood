import type { ReactNode } from "react";
import type { PracticeSiteId, PracticeStep } from "@/lib/booking/types";

interface FlowContainerProps {
  site: PracticeSiteId;
  step: PracticeStep;
  /** Heading of the current step, shown as the one h2 of the flow. */
  heading: string;
  className?: string;
  headingClassName?: string;
  children: ReactNode;
}

/** The booking flow of a practice site. `data-step` always names the step the visitor is on. */
export function FlowContainer({ site, step, heading, className, headingClassName, children }: FlowContainerProps) {
  const headingId = `practice-${site}-step`;
  return (
    <section data-practice-flow={site} data-step={step} aria-labelledby={headingId} className={className}>
      <h2 id={headingId} className={headingClassName}>
        {heading}
      </h2>
      {children}
    </section>
  );
}
