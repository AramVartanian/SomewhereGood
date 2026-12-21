import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";

/** Shared frame of Your plans and Your places. */
export function ListPage({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <main className="mx-auto max-w-[760px] px-5 pb-20 pt-10 sm:pt-14">
      <h1 className="t-title">{title}</h1>
      <p className="mt-3 max-w-[560px] text-base text-muted">{intro}</p>
      {children}
    </main>
  );
}

export function EmptyList({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="card-panel mt-8 p-6">
      <h2 className="t-heading">{title}</h2>
      <p className="mt-2 max-w-[480px] text-base text-muted">{children}</p>
      <Link href="/" className="press mt-5 inline-flex min-h-11 items-center gap-2 rounded-control bg-red px-5 text-sm font-semibold text-white transition-colors hover:bg-red-dark">
        Plan a day <ArrowRight size={16} strokeWidth={1.5} aria-hidden="true" />
      </Link>
    </section>
  );
}

export const LIST_BUTTON = "press inline-flex min-h-11 items-center gap-1.5 rounded-control border px-3 text-sm font-medium transition-colors disabled:opacity-50 sm:min-h-9";
