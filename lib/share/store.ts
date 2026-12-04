import "server-only";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import type { PlaceRecord } from "@/lib/places/types";
import { kv } from "@/lib/redis";
import { isShareId } from "./id";
import type { ShareSkeleton } from "./types";

/** A shared link works for 30 days. */
const SHARE_TTL_S = 30 * 24 * 60 * 60;
/** Google's place content may only be cached temporarily: one hour, never longer. */
const SHARE_PLACES_TTL_S = 60 * 60;
/** 9 random bytes are exactly 12 base64url characters. */
const ID_BYTES = 9;

const text = z.string().max(2_000);
const skeletonSchema = z.object({
  version: z.literal(1),
  title: text,
  dayName: text,
  location: text,
  sections: z.array(
    z.object({
      heading: text,
      subtitle: text,
      places: z.array(
        z.object({
          id: z.string().min(1).max(300),
          number: z.number().int(),
          pinLabel: z.string().max(10),
          isMain: z.boolean(),
          why: text,
          highlight: text.nullable(),
          plannedTime: z.string().max(10).nullable(),
        }),
      ),
    }),
  ),
  timeline: z.array(z.object({ time: z.string().max(10), label: text, placeId: z.string().min(1).max(300), number: z.number().int() })),
});

export function newShareId(): string {
  return randomBytes(ID_BYTES).toString("base64url");
}

export async function saveShare(skeleton: ShareSkeleton): Promise<string> {
  const id = newShareId();
  await kv().set(`share:${id}`, skeleton, SHARE_TTL_S);
  return id;
}

/** The skeleton for a share id, or null when unknown, expired or not a skeleton. */
export async function loadShare(id: string): Promise<ShareSkeleton | null> {
  if (!isShareId(id)) return null;
  const raw = await kv().get<unknown>(`share:${id}`);
  const parsed = skeletonSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export async function loadSharePlaces(id: string): Promise<PlaceRecord[] | null> {
  return kv().get<PlaceRecord[]>(`share-places:${id}`);
}

export async function saveSharePlaces(id: string, places: PlaceRecord[]): Promise<void> {
  await kv().set(`share-places:${id}`, places, SHARE_PLACES_TTL_S);
}
