import { SlotsSearchForm } from "@/components/practice/slots/SlotsSearchForm";
import { todayIso } from "@/lib/booking/practice/availability";
import { parseRun, type RawSearchParams } from "@/lib/booking/practice/params";

export default async function SlotsPracticePage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const run = parseRun(await searchParams);
  return <SlotsSearchForm run={run} today={todayIso(new Date())} />;
}
