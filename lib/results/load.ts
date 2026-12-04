import "server-only";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { buildResults, type RawReport } from "./build";
import type { ResultsData } from "./types";

const EVALS_DIR = path.join(process.cwd(), "docs", "evals");

/** Reads every .json report in docs/evals. A missing folder or a file that is not JSON is skipped, never thrown. */
export function readReports(dir: string = EVALS_DIR): RawReport[] {
  let names: string[];
  try {
    names = readdirSync(dir)
      .filter((n) => n.endsWith(".json"))
      .sort();
  } catch {
    return [];
  }
  return names.flatMap((name) => {
    try {
      return [{ name, json: JSON.parse(readFileSync(path.join(dir, name), "utf8")) as unknown }];
    } catch {
      return [];
    }
  });
}

export function loadResults(dir?: string): ResultsData {
  return buildResults(readReports(dir));
}
