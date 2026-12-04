/** Swiss numbers have nine digits after the country code: 44 123 45 67. */
const SWISS_INTERNATIONAL = /^(?:\+|00)41(\d{9})$/;
const SWISS_NATIONAL = /^0(\d{9})$/;

function groupSwiss(nine: string): string {
  return `${nine.slice(0, 2)} ${nine.slice(2, 5)} ${nine.slice(5, 7)} ${nine.slice(7)}`;
}

/**
 * A phone number laid out for reading: "+41 44 123 45 67" for a Swiss number,
 * "044 123 45 67" for a Swiss national one, anything else as given.
 */
export function formatPhone(raw: string): string {
  const given = raw.trim();
  const compact = given.replace(/\(0\)/g, "").replace(/[\s\-./()]/g, "");
  const international = SWISS_INTERNATIONAL.exec(compact);
  if (international) return `+41 ${groupSwiss(international[1])}`;
  const national = SWISS_NATIONAL.exec(compact);
  if (national) return `0${groupSwiss(national[1])}`;
  return given;
}

export interface ContactLabel {
  kind: "phone" | "email";
  text: string;
}

function decode(value: string): string | null {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}

/** What to print on a tel: or mailto: button; the link itself keeps the raw target. */
export function contactLabel(href: string): ContactLabel | null {
  if (href.startsWith("tel:")) {
    const number = decode(href.slice("tel:".length))?.trim();
    return number ? { kind: "phone", text: formatPhone(number) } : null;
  }
  if (href.startsWith("mailto:")) {
    const address = decode(href.slice("mailto:".length).split("?")[0])?.trim();
    return address ? { kind: "email", text: address } : null;
  }
  return null;
}
