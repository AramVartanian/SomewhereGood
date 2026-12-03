import { isIP } from "node:net";

/**
 * Decides whether an IP address is on the public internet. Used before any
 * outbound request to an address that came from outside, so that a page
 * cannot point us at our own network.
 */

const IPV4_BITS = 32;
const IPV6_GROUPS = 8;
const OCTET_MAX = 255;
const OCTET_VALUES = 256;

/** Private, loopback, link-local, CGNAT, multicast, reserved and documentation ranges. */
const BLOCKED_IPV4_RANGES = [
  "0.0.0.0/8",
  "10.0.0.0/8",
  "100.64.0.0/10",
  "127.0.0.0/8",
  "169.254.0.0/16",
  "172.16.0.0/12",
  "192.0.0.0/24",
  "192.0.2.0/24",
  "192.168.0.0/16",
  "198.18.0.0/15",
  "198.51.100.0/24",
  "203.0.113.0/24",
  "224.0.0.0/4",
  "240.0.0.0/4",
] as const;

function parseIpv4(text: string): number[] | null {
  const parts = text.split(".");
  if (parts.length !== 4) return null;
  const octets = parts.map((part) => (/^\d{1,3}$/.test(part) ? Number(part) : Number.NaN));
  return octets.every((octet) => octet >= 0 && octet <= OCTET_MAX) ? octets : null;
}

function toInt(octets: readonly number[]): number {
  return octets.reduce((sum, octet) => sum * OCTET_VALUES + octet, 0);
}

const BLOCKED_IPV4 = BLOCKED_IPV4_RANGES.map((range) => {
  const [base = "", prefix = ""] = range.split("/");
  return { base: toInt(parseIpv4(base) ?? []), size: 2 ** (IPV4_BITS - Number(prefix)) };
});

function isPublicIpv4(octets: readonly number[]): boolean {
  const value = toInt(octets);
  return !BLOCKED_IPV4.some(({ base, size }) => value >= base && value < base + size);
}

/** Rewrites a dotted IPv4 tail ("::ffff:10.0.0.1") as two hex groups. */
function withHexTail(text: string): string | null {
  const lastColon = text.lastIndexOf(":");
  const tail = text.slice(lastColon + 1);
  if (!tail.includes(".")) return text;
  const octets = parseIpv4(tail);
  if (!octets) return null;
  const [a = 0, b = 0, c = 0, d = 0] = octets;
  return `${text.slice(0, lastColon + 1)}${(a * OCTET_VALUES + b).toString(16)}:${(c * OCTET_VALUES + d).toString(16)}`;
}

/** Eight 16-bit groups, or null when the text is not a plain IPv6 address. */
function parseIpv6(text: string): number[] | null {
  const hex = text.includes("%") ? null : withHexTail(text);
  if (hex === null) return null;
  const halves = hex.split("::");
  if (halves.length > 2) return null;
  const isCompressed = halves.length === 2;
  const [head = "", tail = ""] = halves;
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const missing = IPV6_GROUPS - left.length - right.length;
  if (isCompressed ? missing < 1 : missing !== 0) return null;
  const groups = [...left, ...Array<string>(isCompressed ? missing : 0).fill("0"), ...right];
  if (!groups.every((group) => /^[0-9a-f]{1,4}$/i.test(group))) return null;
  return groups.map((group) => Number.parseInt(group, 16));
}

function embeddedIpv4(high: number, low: number): number[] {
  return [high >> 8, high & 0xff, low >> 8, low & 0xff];
}

function isPublicIpv6(groups: readonly number[]): boolean {
  const [g0 = 0, g1 = 0, g2 = 0, g3 = 0, g4 = 0, g5 = 0, g6 = 0, g7 = 0] = groups;
  const isLeadingZero = g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0;
  // ::, ::1, IPv4-compatible and IPv4-mapped addresses are judged by the IPv4 address inside.
  if (isLeadingZero && (g5 === 0 || g5 === 0xffff)) return isPublicIpv4(embeddedIpv4(g6, g7));
  // NAT64 and 6to4 also carry an IPv4 address.
  if (g0 === 0x64 && g1 === 0xff9b && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0) return isPublicIpv4(embeddedIpv4(g6, g7));
  if (g0 === 0x2002) return isPublicIpv4(embeddedIpv4(g1, g2));
  if ((g0 & 0xfe00) === 0xfc00) return false; // unique local fc00::/7
  if ((g0 & 0xffc0) === 0xfe80) return false; // link-local fe80::/10
  if ((g0 & 0xffc0) === 0xfec0) return false; // old site-local fec0::/10
  if ((g0 & 0xff00) === 0xff00) return false; // multicast ff00::/8
  if (g0 === 0x2001 && g1 === 0x0db8) return false; // documentation
  if (g0 === 0x2001 && g1 === 0) return false; // Teredo tunnels
  return true;
}

/** True only for an IP address that is safe to connect to from a server. Anything unparseable is not. */
export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) {
    const octets = parseIpv4(address);
    return octets !== null && isPublicIpv4(octets);
  }
  if (family === 6) {
    const groups = parseIpv6(address);
    return groups !== null && isPublicIpv6(groups);
  }
  return false;
}
