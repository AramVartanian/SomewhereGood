import { AwkwardForm } from "@/components/practice/awkward/AwkwardForm";
import { todayIso } from "@/lib/booking/practice/availability";
import { parseRun, type RawSearchParams } from "@/lib/booking/practice/params";

export default async function AwkwardPracticePage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const run = parseRun(await searchParams);
  return <AwkwardForm run={run} today={todayIso(new Date())} />;
}
