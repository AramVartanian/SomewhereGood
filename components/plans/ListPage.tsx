import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, type LucideIcon } from "lucide-react";

export interface ListNote {
  Icon: LucideIcon;
  title: string;
  text: string;
}

/**
 * Shared frame of Your plans and Your places: the title on the city photo, three short
 * notes on how the list works, then the list itself in light panels.
 */
export function ListPage({ title, intro, notes, children }: { title: string; intro: string; notes: readonly ListNote[]; children: ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-[1040px] px-4 pb-16 sm:px-8 sm:pb-24">
      <header className="px-1 pb-8 pt-10 sm:pb-10 sm:pt-20">
        <h1 className="animate-lift t-page">{title}</h1>
        <p className="animate-fade-up mt-4 max-w-[52ch] text-base leading-relaxed text-white/85 [text-shadow:0_1px_14px_rgba(11,19,38,0.9)] sm:text-lg">{intro}</p>
      </header>
      {/* On a phone the list comes first and the notes follow it, so your plans are on the first screen. */}
      <div className="flex flex-col gap-5 sm:gap-6">
        <ul
          aria-label="How this list works"
          className="animate-fade-up grid overflow-hidden rounded-card border border-white/15 bg-night/45 backdrop-blur-md max-sm:order-last sm:grid-cols-3"
        >
          {notes.map(({ Icon, title: noteTitle, text }) => (
            <li key={noteTitle} className="flex gap-3.5 border-white/10 p-5 text-white max-sm:border-b max-sm:last:border-b-0 sm:border-r sm:last:border-r-0">
              <span className="grid size-9 flex-none place-items-center rounded-full bg-amber/15 text-amber">
                <Icon size={17} strokeWidth={1.5} aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold">{noteTitle}</span>
                <span className="mt-1 block text-sm leading-relaxed text-white/70">{text}</span>
              </span>
            </li>
          ))}
        </ul>
        <div className="space-y-5 sm:space-y-6">{children}</div>
      </div>
    </main>
  );
}

/** A light panel on the photo that holds one group of the list. */
export function ListPanel({ id, title, note, children }: { id: string; title: string; note?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="rounded-card bg-cream p-5 shadow-[var(--shadow-pop)] sm:p-7">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id={id} className="t-heading">
          {title}
        </h2>
        {note && <p className="text-sm text-muted">{note}</p>}
      </div>
      {children}
    </section>
  );
}

export function EmptyList({ Icon, title, children }: { Icon: LucideIcon; title: string; children: ReactNode }) {
  return (
    <section className="rounded-card bg-cream px-6 py-10 text-center shadow-[var(--shadow-pop)] sm:py-14">
      <span className="mx-auto grid size-12 place-items-center rounded-full bg-red-soft text-red">
        <Icon size={22} strokeWidth={1.5} aria-hidden="true" />
      </span>
      <h2 className="t-heading mt-4">{title}</h2>
      <p className="mx-auto mt-2 max-w-[44ch] text-base text-muted">{children}</p>
      <Link href="/" className="press mt-6 inline-flex min-h-11 items-center gap-2 rounded-full bg-red px-5 text-sm font-semibold text-white transition-colors hover:bg-red-dark">
        Plan your night out <ArrowRight size={16} strokeWidth={1.5} aria-hidden="true" />
      </Link>
    </section>
  );
}

export const LIST_BUTTON = "press inline-flex min-h-11 items-center gap-1.5 rounded-control border px-3 text-sm font-medium transition-colors disabled:opacity-50 sm:min-h-9";
/** Round icon buttons, the same as on the plan page; the name is for screen readers and shows on hover. */
export const ICON_BUTTON = "press grid size-11 flex-none place-items-center rounded-full border transition-colors disabled:opacity-50 sm:size-10";
