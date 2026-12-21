import { redirect } from "next/navigation";

/** The old questionnaire is now the guided start. */
export default function QuizPage() {
  redirect("/start");
}
