import Link from "next/link";
import { NewsletterForm } from "@/components/NewsletterForm";

/** The personal plan inquiry: the same Mailchimp sign-up as the newsletter, so the team finds every inquiry in Mailchimp. */
export function PersonalForm() {
  return (
    <section id="request" aria-labelledby="request-title" className="scroll-mt-20 border-t border-line pt-12">
      <h2 id="request-title" className="t-heading text-center">
        Tell us about your visitors
      </h2>
      <p className="mt-2 text-center text-muted">A real person from our team adapts your plan to your group, budget and timing.</p>
      <div className="mx-auto mt-6 max-w-[560px]">
        <NewsletterForm idPrefix="inquiry" submitLabel="Inquire" />
        <p className="mt-3 text-xs text-muted">
          What you send here goes to our Mailchimp list so our team can reply; see our{" "}
          <Link href="/privacy" className="underline underline-offset-2 hover:text-red">
            privacy page
          </Link>
          .
        </p>
      </div>
    </section>
  );
}
