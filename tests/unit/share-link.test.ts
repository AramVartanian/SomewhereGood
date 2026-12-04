import { describe, expect, it, vi } from "vitest";
import { requestShareLink, shareText, whatsappHref } from "@/lib/share/link";

const ORIGIN = "https://somewhere.example";

function respond(body: unknown, status = 200) {
  return vi.fn(async () => new Response(JSON.stringify(body), { status }));
}

describe("requestShareLink", () => {
  it("posts the search id and returns an absolute link", async () => {
    const fetchFn = respond({ ok: true, id: "abcdefghijkl", path: "/p/abcdefghijkl" });
    expect(await requestShareLink("s1", ORIGIN, fetchFn)).toEqual({ kind: "ok", url: `${ORIGIN}/p/abcdefghijkl` });
    expect(fetchFn).toHaveBeenCalledWith("/api/share", expect.objectContaining({ method: "POST", body: JSON.stringify({ searchId: "s1" }) }));
  });

  it("tells an expired plan apart from other failures", async () => {
    expect(await requestShareLink("s1", ORIGIN, respond({ ok: false, reason: "expired" }, 404))).toEqual({ kind: "expired" });
    expect(await requestShareLink("s1", ORIGIN, respond({ ok: false, reason: "rate_limited" }, 429))).toEqual({ kind: "error" });
    expect(await requestShareLink("s1", ORIGIN, vi.fn(async () => Promise.reject(new Error("offline"))))).toEqual({ kind: "error" });
  });
});

describe("share text", () => {
  it("is the title and the link, encoded for WhatsApp", () => {
    expect(shareText("Our night", "https://x.example/p/a")).toBe("Our night https://x.example/p/a");
    expect(whatsappHref("Fish & chips", "https://x.example/p/a")).toBe("https://wa.me/?text=Fish%20%26%20chips%20https%3A%2F%2Fx.example%2Fp%2Fa");
  });
});
