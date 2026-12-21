import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";

export const alt = "Somewhere Good: plan your night out, a day or a whole weekend";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const root = process.cwd();

/** Link preview for Instagram and messaging apps: the start page in one picture. */
export default async function OpengraphImage() {
  const [bold, photo] = await Promise.all([
    readFile(path.join(root, "assets", "fonts", "manrope-latin-700-normal.woff")),
    readFile(path.join(root, "public", "images", "manhattan-dusk.jpg")),
  ]);
  const background = `data:image/jpeg;base64,${photo.toString("base64")}`;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", fontFamily: "Manrope", color: "#fff" }}>
        <img src={background} alt="" width={1200} height={800} style={{ position: "absolute", top: 0, left: 0, width: 1200, height: 800, objectFit: "cover" }} />
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: 1200,
            height: 630,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "flex-start",
            paddingTop: 70,
            background: "linear-gradient(180deg, rgba(11,19,38,0.75) 0%, rgba(11,19,38,0.45) 50%, rgba(11,19,38,0.9) 100%)",
          }}
        >
          <div style={{ fontSize: 30, letterSpacing: -0.5 }}>Somewhere Good</div>
          <div style={{ fontSize: 104, letterSpacing: -4, marginTop: 24 }}>Plan your night out.</div>
          <div style={{ fontSize: 32, marginTop: 20, color: "rgba(255,255,255,0.85)" }}>Or a Saturday, or the whole weekend.</div>
        </div>
      </div>
    ),
    { ...size, fonts: [{ name: "Manrope", data: bold, weight: 700, style: "normal" }] },
  );
}
