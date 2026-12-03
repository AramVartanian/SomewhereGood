import { longDate } from "@/lib/booking/practice/calendar";
import { guestsLabel, type PracticeTheme } from "./theme";

interface BookingSummaryProps {
  theme: PracticeTheme;
  partySize: number | null;
  date: string | null;
  time: string | null;
}

/** The choices made so far, as a short list. */
export function BookingSummary({ theme, partySize, date, time }: BookingSummaryProps) {
  const rows: Array<[string, string | null]> = [
    ["Guests", partySize === null ? null : guestsLabel(partySize)],
    ["Date", date === null ? null : longDate(date)],
    ["Time", time],
  ];
  return (
    <dl className={theme.summary}>
      {rows
        .filter((row): row is [string, string] => row[1] !== null)
        .map(([term, value]) => (
          <div key={term} className="flex gap-2">
            <dt className="w-16 shrink-0 opacity-70">{term}</dt>
            <dd className="font-medium">{value}</dd>
          </div>
        ))}
    </dl>
  );
}
