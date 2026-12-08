import { Star } from "lucide-react";

const MAX_STARS = 5;

interface StarsProps {
  /** Rating from 0 to 5; rounded to whole stars for display. */
  value: number;
  size?: number;
}

/** A row of five stars, filled up to the rating, read out as "4 out of 5 stars". */
export function Stars({ value, size = 14 }: StarsProps) {
  const filled = Math.max(0, Math.min(MAX_STARS, Math.round(value)));
  return (
    <span role="img" aria-label={`${filled} out of ${MAX_STARS} stars`} className="inline-flex gap-0.5 text-red">
      {Array.from({ length: MAX_STARS }, (_, i) => (
        <Star key={i} size={size} strokeWidth={1.5} aria-hidden="true" fill={i < filled ? "currentColor" : "none"} className={i < filled ? "" : "text-line"} />
      ))}
    </span>
  );
}
