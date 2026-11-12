import type { Metadata } from "next";
import { PersonalForm } from "@/components/personal/PersonalForm";

export const metadata: Metadata = {
  title: "Personal plans · Somewhere Good",
  description: "A plan made by people who live here.",
};

export default function PersonalPage() {
  return <PersonalForm />;
}
