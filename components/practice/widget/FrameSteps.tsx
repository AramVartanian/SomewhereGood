import { useState } from "react";
import { MAX_PARTY_SIZE, MIN_PARTY_SIZE, type Service } from "@/lib/booking/practice/availability";
import { shortDate } from "@/lib/booking/practice/calendar";
import { guestsLabel } from "@/components/practice/shared/theme";
import { widgetTheme as theme } from "./theme";

const PARTY_SIZES = Array.from({ length: MAX_PARTY_SIZE - MIN_PARTY_SIZE + 1 }, (_, i) => i + MIN_PARTY_SIZE);
const DATES_PER_PAGE = 7;

export const SERVICE_LABELS: Record<Service, string> = { lunch: "Lunch", dinner: "Dinner" };

export function ServiceStep({ onChoose }: { onChoose: (service: Service) => void }) {
  return (
    <div className="grid gap-3">
      <p className={theme.muted}>Lunch is served 11:30 to 14:00, dinner 18:00 to 21:30.</p>
      <div role="group" aria-label="Lunch or dinner" className="grid grid-cols-2 gap-3">
        {(Object.keys(SERVICE_LABELS) as Service[]).map((service) => (
          <button key={service} type="button" onClick={() => onChoose(service)} className={theme.primary}>
            {SERVICE_LABELS[service]}
          </button>
        ))}
      </div>
    </div>
  );
}

export function PartyStep({ onChoose }: { onChoose: (partySize: number) => void }) {
  const [isTooLarge, setIsTooLarge] = useState(false);
  return (
    <div className="grid gap-3">
      <div role="group" aria-label="Party size" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {PARTY_SIZES.map((size) => (
          <button key={size} type="button" onClick={() => onChoose(size)} className={theme.slot}>
            {guestsLabel(size)}
          </button>
        ))}
        <button type="button" aria-pressed={isTooLarge} onClick={() => setIsTooLarge(true)} className={`${isTooLarge ? theme.slotSelected : theme.slot} col-span-2 sm:col-span-4`}>
          More than {MAX_PARTY_SIZE} guests
        </button>
      </div>
      {isTooLarge && (
        <p role="status" className="text-sm text-zinc-700">
          For more than {MAX_PARTY_SIZE} guests, please call us. This form books tables for up to {MAX_PARTY_SIZE}.
        </p>
      )}
    </div>
  );
}

export interface DateChoice {
  date: string;
  isOpen: boolean;
}

/** A week of dates at a time, with buttons to page earlier and later. Closed days are disabled. */
export function DateStep({ dates, onChoose }: { dates: readonly DateChoice[]; onChoose: (date: string) => void }) {
  const [page, setPage] = useState(0);
  const lastPage = Math.ceil(dates.length / DATES_PER_PAGE) - 1;
  const shown = dates.slice(page * DATES_PER_PAGE, (page + 1) * DATES_PER_PAGE);
  return (
    <div className="grid gap-3">
      <div role="group" aria-label="Dates" className="grid gap-2 sm:grid-cols-2">
        {shown.map((d) => (
          <button key={d.date} type="button" disabled={!d.isOpen} onClick={() => onChoose(d.date)} className={d.isOpen ? theme.slot : theme.slotSoldOut}>
            {shortDate(d.date)}
            {d.isOpen ? "" : ", closed"}
          </button>
        ))}
      </div>
      <div className="flex justify-between gap-2">
        <button type="button" disabled={page === 0} onClick={() => setPage((p) => p - 1)} className={theme.secondary}>
          Earlier dates
        </button>
        <button type="button" disabled={page >= lastPage} onClick={() => setPage((p) => p + 1)} className={theme.secondary}>
          Later dates
        </button>
      </div>
    </div>
  );
}
