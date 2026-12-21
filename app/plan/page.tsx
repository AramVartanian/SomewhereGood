import { Suspense } from "react";
import type { Metadata } from "next";
import { PlanView } from "@/components/results/PlanView";

export const metadata: Metadata = {
  title: "Your plan · Somewhere Good",
  robots: { index: false },
};

export default function PlanPage() {
  return (
    <Suspense>
      <PlanView />
    </Suspense>
  );
}
