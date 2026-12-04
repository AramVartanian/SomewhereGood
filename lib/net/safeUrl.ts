const WEB_PROTOCOLS = new Set(["http:", "https:"]);

/** The link when it is an absolute http or https URL, else null. Use for any link from outside before it reaches an href. */
export function safeHttpUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    return WEB_PROTOCOLS.has(new URL(value).protocol) ? value : null;
  } catch {
    return null;
  }
}
