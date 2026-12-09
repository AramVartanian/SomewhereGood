import type { Metadata } from "next";
import { PersonalForm } from "@/components/personal/PersonalForm";
import { ObjectionsSection, OfferHero, OutcomesSection, ProofSection } from "@/components/personal/PaywallSections";

export const metadata: Metadata = {
  title: "Let us plan it for you · Somewhere Good",
  description: "Someone who lives in Zurich plans every hour for your visitors. You just show up.",
};

/** Outcome, proof, answers to doubts, then the inquiry form. One button at the top, one at the form. */
export default function PersonalPage() {
  return (
    <main className="mx-auto max-w-[720px] px-5 pb-16 pt-8">
      <OfferHero />
      <OutcomesSection />
      <ProofSection />
      <ObjectionsSection />
      <PersonalForm />
    </main>
  );
}
