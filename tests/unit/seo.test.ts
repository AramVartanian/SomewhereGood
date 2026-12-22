import { describe, expect, it } from "vitest";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { INDEXED_PAGES, jsonLdScript, pageMetadata, SITE_URL, siteJsonLd } from "@/lib/seo";

describe("seo", () => {
  it("uses one public https address without a trailing slash", () => {
    expect(SITE_URL).toMatch(/^https:\/\/[^/]+$/);
  });

  it("lists only public pages in the sitemap, as absolute URLs", () => {
    const urls = sitemap().map((e) => e.url);
    expect(urls).toHaveLength(INDEXED_PAGES.length);
    expect(urls.every((u) => u.startsWith(SITE_URL))).toBe(true);
    expect(urls.some((u) => /admin|practice|api|\/p\/|\/plan/.test(u))).toBe(false);
  });

  it("keeps crawlers out of the admin, practice sites and API, and names the sitemap", () => {
    const r = robots();
    const rules = Array.isArray(r.rules) ? r.rules[0] : r.rules;
    expect(rules.disallow).toEqual(expect.arrayContaining(["/api/", "/admin", "/practice"]));
    expect(r.sitemap).toBe(`${SITE_URL}/sitemap.xml`);
  });

  it("gives a page its own canonical URL and preview text", () => {
    const m = pageMetadata({ title: "About", description: "What it is.", path: "/about" });
    expect(m.alternates?.canonical).toBe("/about");
    expect(m.openGraph?.title).toBe("About | Somewhere Good");
    expect(m.openGraph?.description).toBe("What it is.");
    expect(JSON.stringify(m.openGraph?.images)).toContain("/opengraph-image");
  });

  it("names the maker in the structured data", () => {
    const data = siteJsonLd() as { creator: { name: string } };
    expect(data.creator.name).toBe("Aram Vartanian");
  });

  it("escapes < so the structured data cannot close its script tag", () => {
    expect(jsonLdScript({ name: "</script><script>x" })).not.toContain("<");
  });
});
