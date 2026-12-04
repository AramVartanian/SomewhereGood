import { ChevronLeft, ChevronRight } from "lucide-react";
import { WEEKDAY_HEADERS, longDate, monthGrid, monthLabel, shiftMonth } from "@/lib/booking/practice/calendar";
import { calendarTheme as theme } from "./theme";

export type DayStatus = "open" | "closed" | "outside";

interface MonthCalendarProps {
  month: string;
  firstMonth: string;
  lastMonth: string;
  selected: string | null;
  statusOf: (date: string) => DayStatus;
  onMonthChange: (month: string) => void;
  onSelect: (date: string) => void;
}

const DAY = "aspect-square w-full rounded-lg text-sm tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600";
const DAY_CLASS: Record<DayStatus | "selected", string> = {
  open: `${DAY} border border-slate-300 bg-white text-slate-900 hover:border-indigo-600`,
  selected: `${DAY} border border-indigo-600 bg-indigo-600 font-semibold text-white`,
  closed: `${DAY} cursor-not-allowed bg-slate-100 text-slate-500 line-through`,
  outside: `${DAY} cursor-not-allowed text-slate-400`,
};
const STATUS_SUFFIX: Record<DayStatus, string> = { open: "", closed: ", closed", outside: ", not bookable" };

function DayButton({ date, status, isSelected, onSelect }: { date: string; status: DayStatus; isSelected: boolean; onSelect: (date: string) => void }) {
  return (
    <button
      type="button"
      disabled={status !== "open"}
      aria-pressed={status === "open" ? isSelected : undefined}
      aria-label={`${longDate(date)}${STATUS_SUFFIX[status]}`}
      onClick={() => onSelect(date)}
      className={isSelected ? DAY_CLASS.selected : DAY_CLASS[status]}
    >
      {Number(date.slice(8, 10))}
    </button>
  );
}

/** A month of day buttons, Monday first. Closed days and days outside the booking window are disabled. */
export function MonthCalendar({ month, firstMonth, lastMonth, selected, statusOf, onMonthChange, onSelect }: MonthCalendarProps) {
  return (
    <div className="max-w-sm">
      <div className="mb-2 flex items-center justify-between gap-2">
        <button type="button" aria-label="Previous month" disabled={month <= firstMonth} onClick={() => onMonthChange(shiftMonth(month, -1))} className={theme.secondary}>
          <ChevronLeft size={18} strokeWidth={1.5} aria-hidden="true" />
        </button>
        <p aria-live="polite" className="text-base font-semibold text-slate-900">
          {monthLabel(month)}
        </p>
        <button type="button" aria-label="Next month" disabled={month >= lastMonth} onClick={() => onMonthChange(shiftMonth(month, 1))} className={theme.secondary}>
          <ChevronRight size={18} strokeWidth={1.5} aria-hidden="true" />
        </button>
      </div>
      <div role="group" aria-label={`Days in ${monthLabel(month)}`} className="grid grid-cols-7 gap-1">
        {WEEKDAY_HEADERS.map((day) => (
          <span key={day} aria-hidden="true" className="pb-1 text-center text-xs font-medium text-slate-600">
            {day}
          </span>
        ))}
        {monthGrid(month)
          .flat()
          .map((date, index) =>
            date === null ? <span key={`pad-${index}`} /> : <DayButton key={date} date={date} status={statusOf(date)} isSelected={date === selected} onSelect={onSelect} />,
          )}
      </div>
      <p className={theme.muted}>Crossed-out days are closed.</p>
    </div>
  );
}
