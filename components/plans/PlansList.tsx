"use client";

import { useMemo } from "react";
import Link from "next/link";
import { Bookmark, CalendarDays, ChevronRight, Clock, ListChecks, Trash2 } from "lucide-react";
import { track } from "@/lib/analytics";
import { formatWishDate } from "@/lib/booking/wish";
import { savePrefs } from "@/lib/plans/client";
import { planPath } from "@/lib/plans/id";
import { keptUntil, planLibrary, shownPlans, UNDO_MS, type PlanEntry } from "@/lib/plans/library";
import { useIsClient } from "@/lib/useIsClient";
import { usePlans } from "@/lib/useLibrary";
import { HoldButton } from "@/components/ui/HoldButton";
import { useToast } from "@/components/ui/Toast";
import { EmptyList, ICON_BUTTON, ListPanel } from "./ListPage";

const UNTIL = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
const IDLE = "border-line bg-paper text-ink hover:border-red hover:text-red";

interface RowProps {
  entry: PlanEntry;
  onKeep: (entry: PlanEntry) => void;
  onDelete: (entry: PlanEntry) => void;
}

function PlanRow({ entry, onKeep, onDelete }: RowProps) {
  const day = entry.date ? formatWishDate(entry.date) : entry.dayName;
  const stops = `${entry.stops} ${entry.stops === 1 ? "stop" : "stops"}`;
  const until = UNTIL.format(keptUntil(entry));
  return (
    <li className="flex items-center gap-3 py-4 sm:gap-4">
      <Link href={planPath(entry.id)} className="group min-w-0 flex-1 whitespace-normal rounded-control">
        <span className="block text-sm text-muted">
          <CalendarDays size={14} strokeWidth={1.5} className="-mt-0.5 mr-1.5 inline-block text-red" aria-hidden="true" />
          {day} in {entry.city} · {stops}
        </span>
        <span className="mt-1 flex items-center gap-1 text-base font-semibold leading-snug text-ink group-hover:text-red sm:text-lg">
          <span className="min-w-0">{entry.title}</span>
          <ChevronRight size={18} strokeWidth={1.5} className="flex-none text-muted transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </span>
        <span className={`mt-1.5 inline-flex items-center gap-1.5 text-xs font-medium ${entry.kept ? "text-red-dark" : "text-muted"}`}>
          {entry.kept ? <Bookmark size={13} strokeWidth={1.5} fill="currentColor" aria-hidden="true" /> : <Clock size={13} strokeWidth={1.5} aria-hidden="true" />}
          {entry.kept ? `Saved until ${until}` : `Kept until ${until}`}
        </span>
      </Link>
      <div className="flex flex-none gap-2">
        <button
          type="button"
          aria-pressed={entry.kept}
          aria-label={entry.kept ? `Saved: ${entry.title}. Tap to undo` : `Save ${entry.title}`}
          title={entry.kept ? "Saved for a year. Tap to undo" : "Save for a year"}
          onClick={() => onKeep(entry)}
          className={`${ICON_BUTTON} ${entry.kept ? "border-red/25 bg-red-soft text-red-dark" : IDLE}`}
        >
          <Bookmark key={String(entry.kept)} size={17} strokeWidth={1.5} fill={entry.kept ? "currentColor" : "none"} className={entry.kept ? "animate-heart" : undefined} aria-hidden="true" />
        </button>
        <HoldButton label={`Delete ${entry.title}`} hint="Hold" title="Hold to delete" onConfirm={() => onDelete(entry)} className={`${ICON_BUTTON} text-xs font-medium ${IDLE}`}>
          <Trash2 size={17} strokeWidth={1.5} aria-hidden="true" />
        </HoldButton>
      </div>
    </li>
  );
}

function Group({ title, note, entries, ...actions }: { title: string; note: string; entries: PlanEntry[] } & Omit<RowProps, "entry">) {
  if (entries.length === 0) return null;
  return (
    <ListPanel id={`plans-${title.toLowerCase()}`} title={title} note={note}>
      <ul className="mt-2 divide-y divide-line">
        {entries.map((entry) => (
          <PlanRow key={entry.id} entry={entry} {...actions} />
        ))}
      </ul>
    </ListPanel>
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
      {kept.length + recent.length === 0 && (
        <EmptyList Icon={ListChecks} title="No plans yet">
          Every plan you make shows up here by itself, so you can come back to it later.
        </EmptyList>
      )}
      <Group title="Saved" note="Kept for a year from when you saved it." entries={kept} onKeep={onKeep} onDelete={onDelete} />
      <Group title="Recent" note="Kept for 30 days. Save one to keep it longer." entries={recent} onKeep={onKeep} onDelete={onDelete} />
      {toast}
    </>
  );
}
