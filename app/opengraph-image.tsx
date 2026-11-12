import { ImageResponse } from "next/og";

export const alt = "Somewhere Good: your people & the perfect plan";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

async function playfair(): Promise<ArrayBuffer | null> {
  try {
    const css = await (await fetch("https://fonts.googleapis.com/css2?family=Playfair+Display:wght@600&display=swap")).text();
    const url = css.match(/src: url\((.+?)\) format/)?.[1];
    return url ? await (await fetch(url)).arrayBuffer() : null;
  } catch {
    return null;
  }
}

/** Link preview for Instagram and messaging apps. */
export default async function OpengraphImage() {
  const font = await playfair();
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "#FBF8F1",
          color: "#A8232F",
          fontFamily: font ? "Playfair" : "serif",
        }}
      >
        <div style={{ fontSize: 150, lineHeight: 0.92, textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center" }}>
          <span>Somewhere</span>
          <span>Good</span>
        </div>
        <div style={{ fontSize: 46, marginTop: 36 }}>Your people &amp; the perfect plan.</div>
        <div style={{ fontSize: 26, marginTop: 28, color: "#7A6A66", fontFamily: "sans-serif" }}>Real places for when friends and family visit</div>
      </div>
    ),
    { ...size, fonts: font ? [{ name: "Playfair", data: font, weight: 600, style: "normal" }] : [] },
  );
}
