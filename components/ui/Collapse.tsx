"use client";

import { useEffect, useState, type ReactNode } from "react";

/** Matches the .collapse transition in globals.css. */
const OPEN_MS = 220;

interface CollapseProps {
  open: boolean;
  /** Let children (popovers) spill out once the block is fully open. */
  overflowWhenOpen?: boolean;
  className?: string;
  children: ReactNode;
}

/** Opens and closes by height without a layout jump. Closed content is hidden from keyboard and screen readers. */
export function Collapse({ open, overflowWhenOpen = false, className = "", children }: CollapseProps) {
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    if (!open) {
      setSettled(false);
      return;
    }
    const timer = window.setTimeout(() => setSettled(true), OPEN_MS);
    return () => window.clearTimeout(timer);
  }, [open]);

  const clip = !(overflowWhenOpen && open && settled);
  return (
    <div className="collapse" data-open={open}>
      <div className={`${clip ? "overflow-hidden" : ""} ${className}`}>{children}</div>
    </div>
  );
}
