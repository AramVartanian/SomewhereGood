import type { BookingEvent } from "@/lib/booking/types";

/** One server-sent event frame for the booking run stream. */
export function encodeBookingEvent(event: BookingEvent): string {
  return `data: ${JSON.stringify(event)}\n\n`;
}
