import type { Slot } from "@/lib/booking/practice/availability";
import type { PracticeTheme } from "./theme";

interface TimeButtonsProps {
  label: string;
  slots: readonly Slot[];
  selected: string | null;
  theme: PracticeTheme;
  onSelect: (time: string) => void;
}

/** Time slots as buttons. Sold-out times are disabled and say so in their name. */
export function TimeButtons({ label, slots, selected, theme, onSelect }: TimeButtonsProps) {
  return (
    <div role="group" aria-label={label} className="grid grid-cols-3 gap-2 sm:grid-cols-5">
      {slots.map((slot) =>
        slot.available ? (
          <button key={slot.time} type="button" aria-pressed={selected === slot.time} onClick={() => onSelect(slot.time)} className={selected === slot.time ? theme.slotSelected : theme.slot}>
            {slot.time}
          </button>
        ) : (
          <button key={slot.time} type="button" disabled className={theme.slotSoldOut}>
            {slot.time} <span className="block text-[11px] leading-tight">sold out</span>
          </button>
        ),
      )}
    </div>
  );
}
