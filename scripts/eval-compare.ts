/**
 * Puts evaluation result files side by side, for example the same booking set
 * run on three models. Reads JSON files only: no model call, no cost.
 *   npm run eval:compare -- docs/evals/booking-2026-12-04-claude-haiku-5-5.json docs/evals/booking-2026-12-04-claude-sonnet-5-5.json [--out docs/evals]
 * Writes compare-<date>.md into the --out folder (default docs/evals).
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { pricesFor } from "@/evals/prices";
import { todayIso } from "@/lib/booking/practice/availability";
import { renderCompareMarkdown, rowsOf, type CompareRow } from "@/lib/evals/compare";

const DEFAULT_OUT = "docs/evals";

function parse(argv: readonly string[]): { files: string[]; out: string } {
  const at = argv.indexOf("--out");
  const out = at === -1 ? DEFAULT_OUT : argv[at + 1];
  if (!out) throw new Error("--out needs a folder");
  const files = argv.filter((arg, i) => !arg.startsWith("--") && (at === -1 || i !== at + 1));
  if (files.length === 0) throw new Error("Name at least one result file, for example docs/evals/booking-2026-12-04.json");
  return { files, out };
}

async function readRows(file: string): Promise<CompareRow[]> {
  const json: unknown = JSON.parse(await readFile(file, "utf8"));
  return rowsOf(file, json, pricesFor);
}

async function main(): Promise<void> {
  const { files, out } = parse(process.argv.slice(2));
  const rows = (await Promise.all(files.map(readRows))).flat();
  const date = todayIso(new Date());
  const markdown = renderCompareMarkdown(rows, date);
  await mkdir(out, { recursive: true });
  const target = path.join(out, `compare-${date}.md`);
  await writeFile(target, markdown, "utf8");
  process.stdout.write(`${markdown}\nWrote ${target}\n`);
}

main().catch((error: unknown) => {
  process.stderr.write(`eval-compare failed: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
