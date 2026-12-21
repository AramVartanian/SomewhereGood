"use client";

import { useMemo } from "react";
import Link from "next/link";
import { Bookmark, ChevronRight, Trash2 } from "lucide-react";
import { track } from "@/lib/analytics";
import { formatWishDate } from "@/lib/booking/wish";
import { savePrefs } from "@/lib/plans/client";
import { planPath } from "@/lib/plans/id";
import { planLibrary, shownPlans, UNDO_MS, type PlanEntry } from "@/lib/plans/library";
import { useIsClient } from "@/lib/useIsClient";
import { usePlans } from "@/lib/useLibrary";
import { HoldButton } from "@/components/ui/HoldButton";
import { useToast } from "@/components/ui/Toast";
import { EmptyList, LIST_BUTTON } from "./ListPage";

interface RowProps {
  entry: PlanEntry;
  onKeep: (entry: PlanEntry) => void;
  onDelete: (entry: PlanEntry) => void;
}

function PlanRow({ entry, onKeep, onDelete }: RowProps) {
  const day = entry.date ? formatWishDate(entry.date) : entry.dayName;
  const stops = `${entry.stops} ${entry.stops === 1 ? "stop" : "stops"}`;
  return (
    <li className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:gap-4">
      <Link href={planPath(entry.id)} className="group min-w-0 flex-1 rounded-control">
        <span className="flex items-center gap-1 text-base font-semibold leading-snug text-ink group-hover:text-red">
          <span className="min-w-0">{entry.title}</span>
          <ChevronRight size={17} strokeWidth={1.5} className="flex-none text-muted transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </span>
        <span className="mt-0.5 block text-sm text-muted">
          {entry.city} · {day} · {stops}
        </span>
      </Link>
      <div className="flex flex-none gap-2">
        <button
          type="button"
          aria-pressed={entry.kept}
          aria-label={entry.kept ? `Saved: ${entry.title}. Tap to undo` : `Save ${entry.title}`}
          onClick={() => onKeep(entry)}
          className={`${LIST_BUTTON} ${entry.kept ? "border-red/25 bg-red-soft text-red-dark" : "border-line bg-paper text-ink hover:border-red hover:text-red"}`}
        >
          <Bookmark key={String(entry.kept)} size={15} strokeWidth={1.5} fill={entry.kept ? "currentColor" : "none"} className={entry.kept ? "animate-heart" : undefined} aria-hidden="true" />
          {entry.kept ? "Saved" : "Save"}
        </button>
        <HoldButton label={`Delete ${entry.title}`} onConfirm={() => onDelete(entry)} className={`${LIST_BUTTON} border-line bg-paper text-ink hover:border-red hover:text-red`}>
          <Trash2 size={15} strokeWidth={1.5} aria-hidden="true" /> Delete
        </HoldButton>
      </div>
    </li>
  );
}

function Group({ title, note, entries, ...actions }: { title: string; note: string; entries: PlanEntry[] } & Omit<RowProps, "entry">) {
  if (entries.length === 0) return null;
  const id = `plans-${title.toLowerCase()}`;
  return (
    <section className="mt-10" aria-labelledby={id}>
      <h2 id={id} className="t-heading">
        {title}
      </h2>
      <p className="mt-1 text-sm text-muted">{note}</p>
      <ul className="mt-3 divide-y divide-line border-y border-line">
        {entries.map((entry) => (
          <PlanRow key={entry.id} entry={entry} {...actions} />
        ))}
      </ul>
    </section>
  );
}

export function PlansList() {
  const isClient = useIsClient();
  const entries = usePlans();
  const { show, toast } = useToast();
  const { kept, recent } = useMemo(() => shownPlans(entries, Date.now()), [entries]);

  const onKeep = (entry: PlanEntry) => {
    const next = !entry.kept;
    planLibrary.setKept(entry.id, next);
    track("plan_save", { kept: next });
    void savePrefs(entry.id, { kept: next }).then((isSaved) => {
      if (isSaved) return;
      planLibrary.setKept(entry.id, entry.kept, entry.touchedAt);
      show({ text: "Could not save that just now. Try again in a moment." });
    });
  };
  const onDelete = (entry: PlanEntry) => {
    planLibrary.markDeleted(entry.id);
    track("plan_delete");
    show({ text: "Plan deleted.", action: { label: "Undo", onClick: () => planLibrary.undoDelete(entry.id) }, duration: UNDO_MS - 500 });
  };

  // The list lives in this browser, so the server has nothing to show.
  if (!isClient) return null;
  return (
    <>
      {kept.length + recent.length === 0 && <EmptyList title="No plans yet">Every plan you make is listed here on its own, so you can come back to it.</EmptyList>}
      <Group title="Saved" note="Kept for a year." entries={kept} onKeep={onKeep} onDelete={onDelete} />
      <Group title="Recent" note="Kept for 30 days. Save one to keep it longer." entries={recent} onKeep={onKeep} onDelete={onDelete} />
      {toast}
    </>
  );
}
