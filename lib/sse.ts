import type { PlanEvent } from "@/lib/plan/types";

export function encodeEvent(event: PlanEvent): string {
  return `data: ${JSON.stringify(event)}\n\n`;
}

/**
 * Incremental decoder for `data:` lines. Feed it text chunks as they arrive;
 * it returns the complete events and keeps any partial line for next time.
 */
export function createEventDecoder(): (chunk: string) => PlanEvent[] {
  let buffer = "";
  return (chunk: string) => {
    buffer += chunk;
    const frames = buffer.split("\n\n");
    buffer = frames.pop() ?? "";
    const events: PlanEvent[] = [];
    for (const frame of frames) {
      const line = frame.split("\n").find((l) => l.startsWith("data: "));
      if (!line) continue;
      try {
        events.push(JSON.parse(line.slice(6)) as PlanEvent);
      } catch {
        // A malformed frame is skipped; the stream continues.
      }
    }
    return events;
  };
}
