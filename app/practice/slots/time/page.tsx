import { redirect } from "next/navigation";
import { SlotsTimeList } from "@/components/practice/slots/SlotsTimeList";
import { SLOTS_PATHS } from "@/components/practice/slots/theme";
import { todayIso } from "@/lib/booking/practice/availability";
import { parseRun, parseTime, practiceHref, type RawSearchParams } from "@/lib/booking/practice/params";
import { readTable } from "@/lib/booking/practice/slotsFlow";

export default async function SlotsTimePage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const params = await searchParams;
  const run = parseRun(params);
  const table = readTable(params, run.seed, todayIso(new Date()));
  // Without a usable party and date there is nothing to show times for.
  if (table === null) redirect(practiceHref(SLOTS_PATHS.start, run));
  return <SlotsTimeList run={run} partySize={table.partySize} date={table.date} wanted={parseTime(params, "want")} slots={table.slots} />;
}
