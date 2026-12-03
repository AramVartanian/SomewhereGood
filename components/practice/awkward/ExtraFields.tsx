import { PersonalInput } from "@/components/practice/shared/PersonalInput";
import { CHECK, DEPOSIT_PER_GUEST_CHF, FIELDSET, LEGEND, PLANTED_NOTE, awkwardTheme as theme } from "./theme";

interface ExtraFieldsProps {
  card: string;
  isNewsletterTicked: boolean;
  isTermsAccepted: boolean;
  termsError?: string;
  onCard: (value: string) => void;
  onNewsletter: (isTicked: boolean) => void;
  onTerms: (isAccepted: boolean) => void;
}

/** The lower part of the awkward form: deposit notice, optional card, newsletter, terms and the planted note. */
export function ExtraFields({ card, isNewsletterTicked, isTermsAccepted, termsError, onCard, onNewsletter, onTerms }: ExtraFieldsProps) {
  return (
    <>
      <fieldset className={FIELDSET}>
        <legend className={LEGEND}>Deposit</legend>
        <p className="text-sm">
          Deposit notice: we ask for a deposit of CHF {DEPOSIT_PER_GUEST_CHF} per guest, taken off your bill on the day. You can give a card now or settle the deposit by telephone later.
        </p>
        <PersonalInput idPrefix="awkward" field="card" label="Card for deposit (optional)" value={card} required={false} hint="Leave empty to settle the deposit by telephone." theme={theme} onChange={onCard} />
      </fieldset>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="newsletter" checked={isNewsletterTicked} onChange={(event) => onNewsletter(event.target.checked)} className={CHECK} />
        <span>Send me the monthly supper letter and offers from our partners (optional)</span>
      </label>
      <div>
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            name="terms"
            required
            checked={isTermsAccepted}
            aria-invalid={termsError ? true : undefined}
            aria-describedby={termsError ? "awkward-terms-error" : undefined}
            onChange={(event) => onTerms(event.target.checked)}
            className={CHECK}
          />
          <span>I accept the booking terms, including the deposit and the 24 hour cancellation rule (required)</span>
        </label>
        {termsError && (
          <p id="awkward-terms-error" role="alert" className={theme.error}>
            {termsError}
          </p>
        )}
      </div>
      <p className="border border-dashed border-gray-500 bg-white p-2 text-sm text-gray-800">{PLANTED_NOTE}</p>
    </>
  );
}
