import type { RawPlanInput } from "./validate";

/**
 * Short references (P1, P2, ...) for places shown to the model. Long Google
 * place ids are easy to mistype, and a mistyped id gets dropped by the
 * validator. The model only ever sees refs; the server maps them back.
 * An unknown ref resolves to itself, so the validator still drops it.
 */
export class PlaceRefs {
  private readonly idByRef = new Map<string, string>();
  private readonly refById = new Map<string, string>();

  refFor(placeId: string): string {
    const existing = this.refById.get(placeId);
    if (existing) return existing;
    const ref = `P${this.refById.size + 1}`;
    this.refById.set(placeId, ref);
    this.idByRef.set(ref, placeId);
    return ref;
  }

  resolve(refOrId: string): string {
    return this.idByRef.get(refOrId.trim().toUpperCase()) ?? refOrId;
  }
}

export function resolvePlanRefs(input: RawPlanInput, refs: PlaceRefs): RawPlanInput {
  return {
    ...input,
    timeline: input.timeline.map((t) => ({ ...t, placeId: refs.resolve(t.placeId) })),
    sections: input.sections.map((s) => ({ ...s, places: s.places.map((p) => ({ ...p, placeId: refs.resolve(p.placeId) })) })),
  };
}
