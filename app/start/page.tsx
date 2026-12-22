import type { Metadata } from "next";
import { FlowQuiz } from "@/components/quiz/FlowQuiz";

/** A step in the planning flow, not a page to land on from search: the start page is. */
export const metadata: Metadata = {
  title: "Plan it",
  description: "Answer a few questions and the agent plans your night out from real Google Maps places.",
  robots: { index: false, follow: true },
};

export default function StartPage() {
  return <FlowQuiz />;
}
