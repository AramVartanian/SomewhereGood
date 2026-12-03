import type { Metadata } from "next";
import { LabPage } from "@/components/practice/lab/LabPage";
import { todayIso } from "@/lib/booking/practice/availability";

export const metadata: Metadata = {
  title: "Booking agent lab",
  description: "Watch the booking agent work on a practice booking page. No real restaurant, no real bookings.",
  robots: { index: false, follow: false },
};

/** Shown only while the practice sites are on: the layout answers 404 otherwise. */
export default function PracticeLabPage() {
  return <LabPage today={todayIso(new Date())} />;
}
