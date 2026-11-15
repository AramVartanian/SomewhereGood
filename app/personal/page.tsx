import type { Metadata } from "next";
import { PersonalForm } from "@/components/personal/PersonalForm";

export const metadata: Metadata = {
  title: "Let us plan it for you · Somewhere Good",
  description: "A plan made by people who live here.",
};

export default function PersonalPage() {
  return <PersonalForm />;
}
