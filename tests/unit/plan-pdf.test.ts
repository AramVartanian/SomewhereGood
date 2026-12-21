import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { GET } from "@/app/api/plans/[id]/pdf/route";
import { POST as places } from "@/app/api/places/route";
import { pdfContent } from "@/lib/pdf/content";
import { renderPlanPdf } from "@/lib/pdf/document";
import { planRequestSchema } from "@/lib/plan/request";
import { saveSearch } from "@/lib/plan/store";
import { newPlanId } from "@/lib/plans/id";
import { startRunKeeper } from "@/lib/plans/runKeeper";
import { RECORDS, samplePlan } from "./share-fixtures";

const get = (id: string, query = "") => GET(new NextRequest(`https://app.example/api/plans/${id}/pdf${query}`), { params: Promise.resolve({ id }) });

describe("the PDF", () => {
  it("lists the stops in the order of the day with addresses, ways and links", () => {
    const plan = { ...samplePlan(), date: "2026-12-26", location: "8001 Zürich, Switzerland" };
    const content = pdfContent(plan, [plan.sections[0].places[0].id]);
    expect(content.when).toBe("Saturday 26 Dec, Zürich");
    expect(content.stops).toHaveLength(plan.sections.length);
    const times = content.stops.flatMap((stop) => (stop.time ? [stop.time] : []));
    expect(times).toEqual([...times].sort());
    expect(content.stops[0].mapsUrl).toMatch(/^https:/);
    expect(content.stops.filter((stop) => stop.isBooked)).toHaveLength(1);
  });

  it("renders a real file, also with names the basic font does not cover", async () => {
    const content = pdfContent(samplePlan(), []);
    const file = await renderPlanPdf({ ...content, title: "Łódź, Şişli and Čapek" });
    expect(file.subarray(0, 5).toString()).toBe("%PDF-");
    expect(file.length).toBeGreaterThan(5000);
  });

  it("is downloaded under the plan's address", async () => {
    const id = newPlanId();
    const plan = { ...samplePlan(), searchId: crypto.randomUUID() };
    const keeper = startRunKeeper(planRequestSchema.parse({ request: "Sushi", planId: id }), crypto.randomUUID());
    await keeper.finish(plan, null);
    await saveSearch(plan.searchId, { request: "Sushi", location: "zurich", plan, places: RECORDS });
    const res = await get(id);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/pdf");
    expect(res.headers.get("content-disposition")).toMatch(/^attachment; filename="[a-z0-9-]+\.pdf"$/);
    expect((await get(id, "?v=unknown")).status).toBe(404);
  });

  it("is not there for an unknown plan", async () => {
    expect((await get("../x")).status).toBe(404);
    expect((await get(newPlanId())).status).toBe(404);
  });
});

describe("names for Your places", () => {
  const post = (body: unknown) => places(new NextRequest("https://app.example/api/places", { method: "POST", body: JSON.stringify(body) }));

  it("refuses anything that is not a short list of place ids", async () => {
    for (const body of [null, {}, { ids: [] }, { ids: ["a/b"] }, { ids: Array.from({ length: 41 }, (_, i) => `p${i}`) }, { ids: ["a"], extra: 1 }]) {
      expect((await post(body)).status).toBe(400);
    }
  });
});
