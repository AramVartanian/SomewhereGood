import { redirect } from "next/navigation";
import { SlotsDetails } from "@/components/practice/slots/SlotsDetails";
import { SLOTS_PATHS } from "@/components/practice/slots/theme";
import { todayIso } from "@/lib/booking/practice/availability";
import { parseRun, practiceHref, type RawSearchParams } from "@/lib/booking/practice/params";
import { readChosenTime, readTable } from "@/lib/booking/practice/slotsFlow";

export default async function SlotsDetailsPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const params = await searchParams;
  const run = parseRun(params);
  const table = readTable(params, run.seed, todayIso(new Date()));
  if (table === null) redirect(practiceHref(SLOTS_PATHS.start, run));
  const time = readChosenTime(params, table);
  // A sold-out or missing time goes back to the list of times.
  if (time === null) redirect(practiceHref(SLOTS_PATHS.time, run, { party: table.partySize, date: table.date }));
  return <SlotsDetails run={run} partySize={table.partySize} date={table.date} time={time} />;
}
