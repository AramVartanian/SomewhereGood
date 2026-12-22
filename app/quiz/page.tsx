import { permanentRedirect } from "next/navigation";

/** The old questionnaire is now the guided start. */
export default function QuizPage() {
  permanentRedirect("/start");
}
