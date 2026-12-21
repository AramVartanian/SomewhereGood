/**
 * Compares two planner result files and prints a Markdown report: per check
 * before and after, per case what changed, and the change in time, tool calls
 * and tokens. Reads two local files, calls nothing.
 *   npx tsx scripts/eval-planner-diff.ts <before.json> <after.json> [--out <file.md>]
 */
import { readFile, writeFile } from "node:fs/promises";
import { diffResults, parseResultFile, renderDiff, type ResultFile } from "@/lib/evals/planner-diff";

const EXIT_FAILED = 1;
const USAGE = "Usage: tsx scripts/eval-planner-diff.ts <before.json> <after.json> [--out <file.md>]\n";

interface DiffArgs {
  before: string;
  after: string;
  out: string | null;
}

function parseArgs(argv: readonly string[]): DiffArgs | null {
  const outAt = argv.indexOf("--out");
  const out = outAt >= 0 ? argv[outAt + 1] : null;
  const files = argv.filter((arg, i) => !(outAt >= 0 && (i === outAt || i === outAt + 1)));
  if (files.length !== 2 || files.some((f) => f.startsWith("--")) || (outAt >= 0 && !out)) return null;
  return { before: files[0], after: files[1], out: out ?? null };
}

async function load(file: string): Promise<ResultFile> {
  try {
    return parseResultFile(JSON.parse(await readFile(file, "utf8")));
  } catch (error: unknown) {
    throw new Error(`${file}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (!args) {
    process.stderr.write(USAGE);
    process.exitCode = EXIT_FAILED;
    return;
  }
  const [before, after] = await Promise.all([load(args.before), load(args.after)]);
  const markdown = renderDiff(diffResults(before, after), before, after);
  if (args.out) {
    await writeFile(args.out, markdown, { encoding: "utf8", flag: "wx" });
    process.stdout.write(`Wrote ${args.out}\n`);
  } else {
    process.stdout.write(markdown);
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(EXIT_FAILED);
});
