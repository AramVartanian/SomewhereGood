import { CalendarFlow } from "@/components/practice/calendar/CalendarFlow";
import { todayIso } from "@/lib/booking/practice/availability";
import { parseRun, type RawSearchParams } from "@/lib/booking/practice/params";

export default async function CalendarPracticePage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const run = parseRun(await searchParams);
  return <CalendarFlow run={run} today={todayIso(new Date())} />;
}
