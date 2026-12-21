const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "2026-12-04" or an ISO timestamp to "4 December 2026". Anything else comes back unchanged. */
export function formatDate(value: string): string {
  const m = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return value;
  const month = MONTHS[Number(m[2]) - 1];
  return month ? `${Number(m[3])} ${month} ${m[1]}` : value;
}

/** 0.9871 to "98.7%". A rate that is a whole 100 or 0 drops the decimal. */
export function formatPercent(rate: number): string {
  const percent = Math.round(rate * 1000) / 10;
  return `${Number.isInteger(percent) ? percent.toFixed(0) : percent.toFixed(1)}%`;
}

export function formatInterval(interval: { low: number; high: number }): string {
  return `${formatPercent(interval.low)} to ${formatPercent(interval.high)}`;
}

/** "claude-sonnet-5-5" to "Sonnet 5.5". Unknown shapes come back unchanged. */
export function modelLabel(model: string): string {
  const m = model.match(/^claude-([a-z]+)-(\d+)-(\d+)$/);
  if (!m) return model;
  return `${m[1][0].toUpperCase()}${m[1].slice(1)} ${m[2]}.${m[3]}`;
}

export function formatSeconds(seconds: number): string {
  return `${seconds.toFixed(1)} s`;
}

/** US dollars; small amounts keep a few digits so 0.0008 does not read as zero. */
export function formatUsd(amount: number): string {
  if (amount >= 0.1) return `$${amount.toFixed(2)}`;
  if (amount >= 0.01) return `$${amount.toFixed(3)}`;
  return `$${amount.toFixed(4)}`;
}
