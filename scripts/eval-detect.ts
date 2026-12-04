/**
 * Measures booking system detection on real Zurich restaurant websites.
 * The labels come from looking at each site by hand on 3 Dec 2026. Each site's
 * homepage is read once (plus at most two of its own pages), nothing else:
 * no booking page is opened and nothing is submitted.
 *   npm run eval:detect
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { detectBooking } from "@/lib/booking/detect";
import { todayIso } from "@/lib/booking/practice/availability";
import type { BookingProvider } from "@/lib/booking/types";
import { safeFetch } from "@/lib/net/safeFetch";

interface LabelledSite {
  name: string;
  url: string;
  /** Any of these counts as right. A site with its own booking form has no system we know. */
  expected: BookingProvider[];
}

const SITES: LabelledSite[] = [
  { name: "Hiltl", url: "https://hiltl.ch", expected: ["aleno"] },
  { name: "Kronenhalle", url: "https://www.kronenhalle.com", expected: ["aleno"] },
  { name: "Widder Hotel", url: "https://www.widderhotel.com", expected: ["aleno"] },
  { name: "Storchen", url: "https://storchen.ch/en", expected: ["aleno"] },
  { name: "Clouds", url: "https://www.clouds.ch", expected: ["aleno"] },
  { name: "Brasserie Lipp", url: "https://www.brasserie-lipp.ch", expected: ["aleno"] },
  { name: "Bodega Española", url: "https://www.bodega-espanola.ch", expected: ["aleno"] },
  { name: "Kindli", url: "https://www.kindli.ch", expected: ["foratable"] },
  { name: "Restaurant Markthalle", url: "https://www.restaurant-markthalle.ch", expected: ["foratable"] },
  { name: "Zunfthaus zur Waag", url: "https://www.zunfthaus-zur-waag.ch", expected: ["foratable"] },
  { name: "Zum Königstuhl", url: "https://www.koenigstuhl.ch", expected: ["guestplan"] },
  { name: "Zeughauskeller", url: "https://www.zeughauskeller.ch", expected: ["none", "contact"] },
];

const OUT_DIR = "docs/evals";

interface Row {
  name: string;
  expected: string;
  got: string;
  hasLink: boolean;
  verdict: "right" | "wrong" | "unreadable";
}

const print = (text: string): void => {
  process.stdout.write(`${text}\n`);
};

/** No cache: every run reads the sites again. */
const noStore = { get: async () => null, set: async () => undefined };

async function check(site: LabelledSite): Promise<Row> {
  const detection = await detectBooking({ placeId: `eval:${site.name}`, websiteUri: site.url }, { fetchPage: (url, opts) => safeFetch(url, opts), store: noStore, now: () => Date.now() });
  const expected = site.expected.join(" or ");
  if (!detection) return { name: site.name, expected, got: "could not read the site", hasLink: false, verdict: "unreadable" };
  return { name: site.name, expected, got: detection.provider, hasLink: detection.bookingUrl !== null, verdict: site.expected.includes(detection.provider) ? "right" : "wrong" };
}

function render(rows: readonly Row[], date: string): string {
  const read = rows.filter((r) => r.verdict !== "unreadable");
  const right = rows.filter((r) => r.verdict === "right").length;
  const withSystem = read.filter((r) => r.got !== "none" && r.got !== "contact");
  return [
    `# Booking system detection, ${date}`,
    "",
    "Twelve Zurich restaurant websites, labelled by hand, read once each. Only the restaurant's own pages were read; no booking page was opened.",
    "",
    `- Read: ${read.length} of ${rows.length}`,
    `- Right system: ${right} of ${read.length} read`,
    `- With a booking page address when a system was found: ${withSystem.filter((r) => r.hasLink).length} of ${withSystem.length}`,
    "",
    "| Restaurant | Expected | Detected | Booking address | Verdict |",
    "|---|---|---|---|---|",
    ...rows.map((r) => `| ${r.name} | ${r.expected} | ${r.got} | ${r.hasLink ? "yes" : "no"} | ${r.verdict} |`),
    "",
    "A small, hand-picked sample: it shows the detection works on the systems Zurich restaurants use most, not how often it is right across the city.",
    "",
  ].join("\n");
}

async function main(): Promise<void> {
  const rows: Row[] = [];
  for (const site of SITES) {
    const row = await check(site);
    rows.push(row);
    print(`${row.verdict.padEnd(10)} ${row.name}: expected ${row.expected}, got ${row.got}`);
  }
  const date = todayIso(new Date());
  await mkdir(OUT_DIR, { recursive: true });
  const markdown = render(rows, date);
  await writeFile(path.join(OUT_DIR, `detect-${date}.md`), markdown);
  await writeFile(path.join(OUT_DIR, `detect-${date}.json`), JSON.stringify({ date, rows }, null, 2));
  print("");
  print(markdown);
}

main().catch((error: unknown) => {
  process.stderr.write(`eval-detect failed: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
