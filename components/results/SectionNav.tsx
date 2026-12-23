"use client";

import { useEffect, useState } from "react";

export interface NavItem {
  id: string;
  label: string;
}

/** The tests in order down the side, the one being read marked as you scroll. Wide screens only. */
export function SectionNav({ items }: { items: readonly NavItem[] }) {
  const [current, setCurrent] = useState(items[0]?.id ?? "");
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setCurrent(visible[0].target.id);
      },
      { rootMargin: "-20% 0px -60% 0px" },
    );
    items.forEach(({ id }) => {
      const node = document.getElementById(id);
      if (node) observer.observe(node);
    });
    return () => observer.disconnect();
  }, [items]);

  return (
    <nav aria-label="On this page" className="sticky top-24 hidden self-start lg:block">
      <ol className="relative border-l border-line">
        {items.map((item, i) => {
          const isCurrent = item.id === current;
          return (
            <li key={item.id}>
              <a
                href={`#${item.id}`}
                aria-current={isCurrent ? "true" : undefined}
                className={`-ml-px flex min-h-10 items-center gap-3 border-l-2 pl-4 text-sm transition-colors ${isCurrent ? "border-red font-semibold text-ink" : "border-transparent text-muted hover:text-ink"}`}
              >
                <span className="w-4 tabular-nums">{i + 1}</span>
                {item.label}
              </a>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
