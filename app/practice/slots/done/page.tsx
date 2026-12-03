import { redirect } from "next/navigation";
import { BookingSummary } from "@/components/practice/shared/BookingSummary";
import { FlowContainer } from "@/components/practice/shared/FlowContainer";
import { SlotsShell } from "@/components/practice/slots/SlotsShell";
import { RESTAURANT_NAME, SLOTS_PATHS, slotsTheme as theme } from "@/components/practice/slots/theme";
import { todayIso } from "@/lib/booking/practice/availability";
import { parseRun, practiceHref, type RawSearchParams } from "@/lib/booking/practice/params";
import { readChosenTime, readTable } from "@/lib/booking/practice/slotsFlow";

/** Last page of the slots site. It only shows the booking; the details page recorded it. */
export default async function SlotsDonePage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const params = await searchParams;
  const run = parseRun(params);
  const table = readTable(params, run.seed, todayIso(new Date()));
  const time = table === null ? null : readChosenTime(params, table);
  if (table === null || time === null) redirect(practiceHref(SLOTS_PATHS.start, run));
  return (
    <SlotsShell run={run} page={4}>
      <FlowContainer site="slots" step="confirmed" heading="Reservation confirmed" headingClassName={theme.heading} className="grid gap-5">
        <p className="text-sm">Thank you. Your table at {RESTAURANT_NAME} is reserved.</p>
        <BookingSummary theme={theme} partySize={table.partySize} date={table.date} time={time} />
      </FlowContainer>
    </SlotsShell>
  );
}
