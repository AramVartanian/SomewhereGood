import "server-only";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import type { PlaceRecord } from "@/lib/places/types";
import { safeTimeZone } from "@/lib/plan/day";
import { kv } from "@/lib/redis";
import { isShareId } from "./id";
import { SKELETON_LIMITS } from "./skeleton";
import type { ShareSkeleton } from "./types";

/** A shared link works for 30 days. */
const SHARE_TTL_S = 30 * 24 * 60 * 60;
/** Google's place content may only be cached temporarily: one hour, never longer. */
const PLACE_TTL_S = 60 * 60;
/** 9 random bytes are exactly 12 base64url characters. */
const ID_BYTES = 9;

const text = z.string().max(2_000);
const capped = (field: keyof typeof SKELETON_LIMITS) => z.string().max(SKELETON_LIMITS[field]);
export const skeletonSchema = z.object({
  version: z.literal(1),
  title: capped("title"),
  dayName: text,
  location: text,
  timeZone: z.string().max(60).optional().transform(safeTimeZone),
  inChf: z.boolean().optional(),
  sections: z.array(
    z.object({
      heading: capped("heading"),
      subtitle: capped("subtitle"),
      places: z.array(
        z.object({
          id: z.string().min(1).max(300),
          number: z.number().int(),
          pinLabel: z.string().max(10),
          isMain: z.boolean(),
          why: capped("why"),
          highlight: capped("highlight").nullable(),
          plannedTime: z.string().max(10).nullable(),
        }),
      ),
    }),
  ),
  timeline: z.array(z.object({ time: z.string().max(10), label: capped("label"), placeId: z.string().min(1).max(300), number: z.number().int() })),
});

export function newShareId(): string {
  return randomBytes(ID_BYTES).toString("base64url");
}

/**
 * Stores a skeleton for 30 days. With a searchId the search points at the
 * share for the same time, so sharing the same plan again gives the same link.
 */
export async function saveShare(skeleton: ShareSkeleton, searchId?: string): Promise<string> {
  const id = newShareId();
  await kv().set(`share:${id}`, skeleton, SHARE_TTL_S);
  if (searchId) await kv().set(`share-by-search:${searchId}`, id, SHARE_TTL_S);
  return id;
}

/** The share id made earlier for a search, when there is one. */
export async function shareIdForSearch(searchId: string): Promise<string | null> {
  const id = await kv().get<unknown>(`share-by-search:${searchId}`);
  return typeof id === "string" && isShareId(id) ? id : null;
}

/** Takes back the share links made for these searches. */
export async function removeSharesFor(searchIds: readonly string[]): Promise<void> {
  const shareIds = await Promise.all(searchIds.map(shareIdForSearch));
  const keys = searchIds.flatMap((searchId, i) => [`share-by-search:${searchId}`, ...(shareIds[i] ? [`share:${shareIds[i]}`] : [])]);
  await kv().remove(...keys);
}

/** The skeleton for a share id, or null when unknown, expired or not a skeleton. */
export async function loadShare(id: string): Promise<ShareSkeleton | null> {
  if (!isShareId(id)) return null;
  const raw = await kv().get<unknown>(`share:${id}`);
  const parsed = skeletonSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

/** Google's content for each place id still in the one hour cache. */
export async function loadCachedPlaces(placeIds: readonly string[]): Promise<Map<string, PlaceRecord>> {
  const hits = await Promise.all(placeIds.map((placeId) => kv().get<PlaceRecord>(`place:${placeId}`)));
  return new Map(hits.flatMap((record, i) => (record && record.id === placeIds[i] ? [[placeIds[i], record] as const] : [])));
}

/** Keeps each place for one hour, keyed by its Google place id. */
export async function cachePlaces(places: readonly PlaceRecord[]): Promise<void> {
  await Promise.all(places.map((place) => kv().set(`place:${place.id}`, place, PLACE_TTL_S)));
}
