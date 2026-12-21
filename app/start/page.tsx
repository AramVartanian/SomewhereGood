import type { Metadata } from "next";
import { FlowQuiz } from "@/components/quiz/FlowQuiz";

export const metadata: Metadata = { title: "Plan it · Somewhere Good" };

export default function StartPage() {
  return <FlowQuiz />;
}
