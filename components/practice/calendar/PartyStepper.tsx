import { Minus, Plus } from "lucide-react";
import { MAX_PARTY_SIZE, MIN_PARTY_SIZE } from "@/lib/booking/practice/availability";
import { guestsLabel } from "@/components/practice/shared/theme";
import { calendarTheme as theme } from "./theme";

/** One past the largest group: shown as "9 or more", which cannot be booked online. */
export const TOO_LARGE = MAX_PARTY_SIZE + 1;

interface PartyStepperProps {
  value: number;
  onChange: (value: number) => void;
  onContinue: () => void;
}

/** Party size with minus and plus buttons. Groups above eight are told to call. */
export function PartyStepper({ value, onChange, onContinue }: PartyStepperProps) {
  const isTooLarge = value >= TOO_LARGE;
  const shown = isTooLarge ? `${TOO_LARGE} or more guests` : guestsLabel(value);
  return (
    <div className="grid gap-3">
      <div className="flex items-center gap-3">
        <button type="button" aria-label="Fewer guests" disabled={value <= MIN_PARTY_SIZE} onClick={() => onChange(value - 1)} className={theme.secondary}>
          <Minus size={18} strokeWidth={1.5} aria-hidden="true" />
        </button>
        <output aria-live="polite" aria-label="Party size" className="min-w-36 text-center text-lg font-semibold tabular-nums text-slate-900">
          {shown}
        </output>
        <button type="button" aria-label="More guests" disabled={isTooLarge} onClick={() => onChange(value + 1)} className={theme.secondary}>
          <Plus size={18} strokeWidth={1.5} aria-hidden="true" />
        </button>
      </div>
      {isTooLarge && (
        <p role="status" className="text-sm text-slate-700">
          For groups larger than {MAX_PARTY_SIZE}, please call the restaurant. Online booking is for up to {MAX_PARTY_SIZE} guests.
        </p>
      )}
      <div>
        <button type="button" disabled={isTooLarge} onClick={onContinue} className={theme.primary}>
          {isTooLarge ? "Continue" : `Continue with ${guestsLabel(value)}`}
        </button>
      </div>
    </div>
  );
}
