"use client";

import { useEffect, useState, type ReactNode, type TransitionEvent } from "react";

interface CollapseProps {
  open: boolean;
  /** Let children (popovers) spill out once the block is fully open. */
  overflowWhenOpen?: boolean;
  /** Called when the height change has finished (at once under reduced motion). Keep it stable (useCallback). */
  onSettled?: (open: boolean) => void;
  className?: string;
  children: ReactNode;
}

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

/** Opens and closes by height without a layout jump. Closed content is hidden from keyboard and screen readers. */
export function Collapse({ open, overflowWhenOpen = false, onSettled, className = "", children }: CollapseProps) {
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    if (!open) setSettled(false);
    if (!window.matchMedia(REDUCED_MOTION).matches) return;
    // No transition runs under reduced motion, so there is nothing to wait for.
    setSettled(open);
    onSettled?.(open);
  }, [open, onSettled]);

  const handleEnd = (e: TransitionEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget || e.propertyName !== "grid-template-rows") return;
    setSettled(open);
    onSettled?.(open);
  };

  const clip = !(overflowWhenOpen && open && settled);
  return (
    <div className="collapse" data-open={open} onTransitionEnd={handleEnd}>
      <div className={`${clip ? "overflow-hidden" : ""} ${className}`}>{children}</div>
    </div>
  );
}
