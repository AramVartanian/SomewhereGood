"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** How much of the block must be on screen before it comes in. */
const THRESHOLD = 0.15;

/**
 * Lets a block rise into place the first time it scrolls into view, and fills any dot
 * meter inside it. Without scripts, or with reduced motion, the block simply shows.
 */
export function Reveal({ children, className = "", delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        node.dataset.shown = "";
        observer.disconnect();
      },
      { threshold: THRESHOLD },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={ref} className={`reveal ${className}`} style={delay ? { transitionDelay: `${delay}ms` } : undefined}>
      {children}
    </div>
  );
}
