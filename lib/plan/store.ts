import type { StoredSearch } from "@/lib/agent/loop";
import { kv } from "@/lib/redis";

/** Places content may only be cached temporarily, so refines work for an hour. */
const SEARCH_TTL_S = 60 * 60;

export async function saveSearch(searchId: string, value: StoredSearch): Promise<void> {
  await kv().set(`plan:${searchId}`, value, SEARCH_TTL_S);
}

export async function removeSearches(searchIds: readonly string[]): Promise<void> {
  await kv().remove(...searchIds.map((id) => `plan:${id}`));
}

export async function loadSearch(searchId: string): Promise<StoredSearch | null> {
  return kv().get<StoredSearch>(`plan:${searchId}`);
}
