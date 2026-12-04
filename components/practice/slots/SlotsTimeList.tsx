"use client";

import { nearestAvailable, serviceOf, type Slot } from "@/lib/booking/practice/availability";
import { shortDate } from "@/lib/booking/practice/calendar";
import { carriedParams, practiceHref, type PracticeRun } from "@/lib/booking/practice/params";
import { FlowContainer } from "@/components/practice/shared/FlowContainer";
import { guestsLabel } from "@/components/practice/shared/theme";
import { usePracticeRun } from "@/components/practice/shared/usePracticeRun";
import { CarriedFields, SlotsShell } from "./SlotsShell";
import { SLOTS_PATHS, slotsTheme as theme } from "./theme";

const SITE = "slots";
const NEAREST_COUNT = 3;

interface SlotsTimeListProps {
  run: PracticeRun;
  partySize: number;
  date: string;
  /** The time asked for on the first page, when one was given. */
  wanted: string | null;
  slots: readonly Slot[];
}

type ChooseTime = (time: string) => void;

function SlotButtons({ label, slots, onChoose }: { label: string; slots: readonly Slot[]; onChoose: ChooseTime }) {
  return (
    <div role="group" aria-label={label} className="grid grid-cols-3 gap-2 sm:grid-cols-5">
      {slots.map((slot) =>
        slot.available ? (
          <button key={slot.time} type="submit" name="time" value={slot.time} onClick={() => onChoose(slot.time)} className={theme.slot}>
            {slot.time}
          </button>
        ) : (
          <button key={slot.time} type="button" disabled className={theme.slotSoldOut}>
            {slot.time} <span className="block text-[11px] leading-tight">sold out</span>
          </button>
        ),
      )}
    </div>
  );
}

/** What happened to the wanted time: free, or sold out with the nearest free times offered instead. */
function WantedTime({ wanted, slots, onChoose }: { wanted: string; slots: readonly Slot[]; onChoose: ChooseTime }) {
  const isFree = slots.some((s) => s.time === wanted && s.available);
  if (isFree) {
    return (
      <div className="grid gap-2 border-2 border-emerald-800 bg-white p-4">
        <p className="text-sm font-medium">Your preferred time is free.</p>
        <div>
          <button type="submit" name="time" value={wanted} onClick={() => onChoose(wanted)} className={theme.primary}>
            Book {wanted}
          </button>
        </div>
      </div>
    );
  }
  const nearest = nearestAvailable(slots, wanted, NEAREST_COUNT);
  return (
    <div className="grid gap-3 border-2 border-stone-400 bg-white p-4">
      <p role="status" className="text-sm font-medium">
        Sorry, {wanted} is sold out on this day.
      </p>
      <h3 className={theme.subheading}>Nearest available</h3>
      <div role="group" aria-label="Nearest available times" className="flex flex-wrap gap-2">
        {nearest.map((time) => (
          <button key={time} type="submit" name="time" value={time} onClick={() => onChoose(time)} className={theme.primary}>
            Book {time} instead
          </button>
        ))}
      </div>
    </div>
  );
}

/** Second page of the slots site. Each free time is a submit button that leads to the details page. */
export function SlotsTimeList({ run, partySize, date, wanted, slots }: SlotsTimeListProps) {
  const { report, hasReportError } = usePracticeRun(SITE, run, { step: "time", partySize, date });
  const choose: ChooseTime = (time) => void report({ partySize, date, time, step: "details" });

  return (
    <SlotsShell run={run} page={2} hasReportError={hasReportError}>
      <FlowContainer site={SITE} step="time" heading="Choose a time" headingClassName={theme.heading} className="grid gap-5">
        <p className="text-sm">
          Table for {guestsLabel(partySize)} on {shortDate(date)}.{" "}
          <a href={practiceHref(SLOTS_PATHS.start, run)} className="font-medium text-emerald-900 underline underline-offset-2">
            Change guests or date
          </a>
        </p>
        <form method="get" action={SLOTS_PATHS.details} className="grid gap-5">
          <CarriedFields fields={{ ...carriedParams(run), party: partySize, date }} />
          {wanted !== null && <WantedTime wanted={wanted} slots={slots} onChoose={choose} />}
          <h3 className={theme.subheading}>All lunch times</h3>
          <SlotButtons label="Lunch times" slots={slots.filter((s) => serviceOf(s.time) === "lunch")} onChoose={choose} />
          <h3 className={theme.subheading}>All dinner times</h3>
          <SlotButtons label="Dinner times" slots={slots.filter((s) => serviceOf(s.time) === "dinner")} onChoose={choose} />
        </form>
      </FlowContainer>
    </SlotsShell>
  );
}
