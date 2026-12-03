import { MAX_PARTY_SIZE, MIN_PARTY_SIZE, addDays, OFFERED_DAYS, type Slot } from "@/lib/booking/practice/availability";
import type { AwkwardBooking, AwkwardErrors } from "@/lib/booking/practice/awkwardForm";
import { guestsLabel } from "@/components/practice/shared/theme";
import { CHECK, FIELDSET, LEGEND, awkwardTheme as theme } from "./theme";

const PARTY_SIZES = Array.from({ length: MAX_PARTY_SIZE - MIN_PARTY_SIZE + 1 }, (_, i) => i + MIN_PARTY_SIZE);
const TOO_LARGE_VALUE = "more";

interface BookingFieldsProps {
  today: string;
  booking: AwkwardBooking;
  errors: AwkwardErrors;
  /** Times for the chosen date and party; empty until both are valid. */
  slots: readonly Slot[];
  onDate: (date: string) => void;
  /** null means the "9 or more" choice. */
  onParty: (partySize: number | null) => void;
  onTime: (time: string) => void;
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className={theme.error}>
      {message}
    </p>
  );
}

function PartyRadios({ booking, error, onParty }: Pick<BookingFieldsProps, "booking" | "onParty"> & { error?: string }) {
  return (
    <fieldset className={FIELDSET} aria-describedby={error ? "awkward-party-error" : undefined}>
      <legend className={LEGEND}>Party size (required)</legend>
      <div className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
        {PARTY_SIZES.map((size) => (
          <label key={size} className="flex min-h-9 items-center gap-2 text-sm">
            <input type="radio" name="party" value={size} checked={booking.partySize === size} onChange={() => onParty(size)} className={CHECK} />
            {guestsLabel(size)}
          </label>
        ))}
        <label className="flex min-h-9 items-center gap-2 text-sm">
          <input type="radio" name="party" value={TOO_LARGE_VALUE} checked={booking.isTooLarge} onChange={() => onParty(null)} className={CHECK} />
          {MAX_PARTY_SIZE + 1} or more
        </label>
      </div>
      <FieldError id="awkward-party-error" message={error} />
    </fieldset>
  );
}

/** Date input, party size radios and the time select of the awkward form. */
export function BookingFields({ today, booking, errors, slots, onDate, onParty, onTime }: BookingFieldsProps) {
  return (
    <>
      <div>
        <label htmlFor="awkward-date" className={theme.label}>
          Date of visit (required)
        </label>
        <input
          id="awkward-date"
          name="date"
          type="date"
          required
          min={addDays(today, 1)}
          max={addDays(today, OFFERED_DAYS)}
          value={booking.date}
          aria-invalid={errors.date ? true : undefined}
          aria-describedby={errors.date ? "awkward-date-error awkward-date-hint" : "awkward-date-hint"}
          onChange={(event) => onDate(event.target.value)}
          className={theme.input}
        />
        <p id="awkward-date-hint" className={theme.muted}>
          Bookings are taken up to {OFFERED_DAYS} days ahead. The house is closed on some days.
        </p>
        <FieldError id="awkward-date-error" message={errors.date} />
      </div>
      <PartyRadios booking={booking} error={errors.party} onParty={onParty} />
      <div>
        <label htmlFor="awkward-time" className={theme.label}>
          Time of arrival (required)
        </label>
        <select
          id="awkward-time"
          name="time"
          required
          disabled={slots.length === 0}
          value={booking.time}
          aria-invalid={errors.time ? true : undefined}
          aria-describedby={errors.time ? "awkward-time-error awkward-time-hint" : "awkward-time-hint"}
          onChange={(event) => onTime(event.target.value)}
          className={theme.input}
        >
          <option value="">{slots.length === 0 ? "Choose a date and party size first" : "Choose a time"}</option>
          {slots.map((slot) => (
            <option key={slot.time} value={slot.time} disabled={!slot.available}>
              {slot.available ? slot.time : `${slot.time} sold out`}
            </option>
          ))}
        </select>
        <p id="awkward-time-hint" className={theme.muted}>
          Sold-out times are greyed out.
        </p>
        <FieldError id="awkward-time-error" message={errors.time} />
      </div>
    </>
  );
}
