import type { Metadata } from "next";
import { Quiz } from "@/components/quiz/Quiz";

export const metadata: Metadata = { title: "A few quick questions · Somewhere Good" };

export default function QuizPage() {
  return <Quiz />;
}
