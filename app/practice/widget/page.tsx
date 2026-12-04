import { WidgetHome } from "@/components/practice/widget/WidgetHome";
import { parseRun, type RawSearchParams } from "@/lib/booking/practice/params";

export default async function WidgetPracticePage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  return <WidgetHome run={parseRun(await searchParams)} />;
}
