import type { CSSProperties, ReactNode } from "react";
import { Stars } from "@/components/Stars";
import type { FeedbackShown } from "@/lib/feedback";

/*
 * Where each note sits on a wide screen, around the title: two on the left, two on the right,
 * each slightly turned. Offsets are from the page centre so the notes clear the title at any width.
 */
const WIDE_SPOTS = [
  "lg:left-[calc(50%-500px)] xl:left-[calc(50%-580px)] lg:top-6 lg:-rotate-[4deg]",
  "lg:left-[calc(50%-480px)] xl:left-[calc(50%-550px)] lg:top-[262px] lg:rotate-[3deg]",
  "lg:right-[calc(50%-500px)] xl:right-[calc(50%-580px)] lg:top-14 lg:rotate-[3deg]",
  "lg:right-[calc(50%-480px)] xl:right-[calc(50%-550px)] lg:top-[290px] lg:-rotate-[2deg]",
];
/** On phones the notes sit in a row; a small turn keeps the pinned look. */
const ROW_TURN = ["-rotate-[2deg]", "rotate-[1.5deg]", "-rotate-[1deg]", "rotate-[2deg]"];

const delay = (ms: number) => ({ "--delay": `${ms}ms` }) as CSSProperties;

interface Note {
  key: string;
  body: ReactNode;
  footer: ReactNode;
}

/** Real quotes read as quotes with the guest's name; planned-day notes read as our own words under their label. */
function notesOf(shown: FeedbackShown): { title: string; notes: Note[] } {
  if (shown.kind === "quotes") {
    return {
      title: "What guests say",
      notes: shown.entries.map((e, i) => ({
        key: `${e.name}-${i}`,
        body: (
          <>
            <Stars value={e.stars} />
            <blockquote className="mt-1.5 font-serif text-[15px] italic leading-snug text-ink">&ldquo;{e.quote}&rdquo;</blockquote>
          </>
        ),
        footer: (
          <>
            <span className="font-semibold text-ink">{e.name}</span>
            {e.age !== null && <span>{e.age}</span>}
          </>
        ),
      })),
    };
  }
  return {
    title: "Days people plan here",
    notes: shown.entries.map((m) => ({
      key: m.label,
      body: (
        <>
          <p className="font-serif text-[17px] font-semibold leading-tight text-red">{m.label}</p>
          <p className="mt-1.5 text-[14px] leading-snug text-ink">{m.text}</p>
        </>
      ),
      footer: null,
    })),
  };
}

/** Pinned notes: beside the title on wide screens, a sideways row below the steps on phones and tablets. */
export function GuestFeedback({ shown }: { shown: FeedbackShown }) {
  const { title, notes } = notesOf(shown);
  if (notes.length === 0) return null;
  return (
    <section
      aria-labelledby="guest-feedback"
      className="mt-20 transition-opacity duration-200 group-has-[[aria-expanded=true]]/main:opacity-30 motion-reduce:transition-none lg:pointer-events-none lg:absolute lg:inset-x-0 lg:top-0 lg:mt-0"
    >
      <h2 id="guest-feedback" className="t-heading lg:sr-only">
        {title}
      </h2>
      <ul className="-mx-5 mt-4 flex snap-x gap-4 overflow-x-auto px-5 py-5 text-left lg:static lg:m-0 lg:block lg:overflow-visible lg:p-0">
        {notes.slice(0, WIDE_SPOTS.length).map((note, index) => (
          <li
            key={note.key}
            className={`animate-rise relative w-[220px] flex-none snap-center rounded-md bg-paper px-4 pb-4 pt-6 shadow-[0_14px_28px_-16px_rgba(42,28,28,0.35)] ring-1 ring-line ${ROW_TURN[index]} transition-transform duration-300 motion-reduce:transition-none lg:pointer-events-auto lg:absolute lg:w-[190px] lg:hover:rotate-0 ${WIDE_SPOTS[index]}`}
            style={delay(420 + index * 90)}
          >
            {/* The pin: a red head with a small highlight. */}
            <span aria-hidden="true" className="absolute left-1/2 top-0 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-red shadow-[0_3px_5px_rgba(42,28,28,0.35)]">
              <span className="absolute left-[3px] top-[3px] size-1.5 rounded-full bg-white/60" />
            </span>
            {note.body}
            {note.footer && <p className="mt-3 flex items-center gap-2 text-xs text-muted">{note.footer}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}
