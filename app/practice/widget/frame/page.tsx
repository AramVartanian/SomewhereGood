import { WidgetFrameFlow } from "@/components/practice/widget/WidgetFrameFlow";
import { todayIso } from "@/lib/booking/practice/availability";
import { parseRun, type RawSearchParams } from "@/lib/booking/practice/params";

/** The booking flow of the embedded site. The homepage shows it in an iframe; it also opens on its own. */
export default async function WidgetFramePage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const run = parseRun(await searchParams);
  return <WidgetFrameFlow run={run} today={todayIso(new Date())} />;
}
