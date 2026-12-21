import "server-only";
import path from "node:path";
import { Document, Font, Link, Page, renderToBuffer, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { PdfContent, PdfStop } from "./content";

const FONT_DIR = path.join(process.cwd(), "assets", "fonts");
const font = (file: string) => path.join(FONT_DIR, file);

/* One typeface, as on the site. Each script range is its own family; the second one fills in letters such as ł or ğ. */
const weights = (range: string) => [400, 600, 700].map((fontWeight) => ({ src: font(`manrope-${range}-${fontWeight}-normal.woff`), fontWeight }));
Font.register({ family: "Manrope", fonts: weights("latin") });
Font.register({ family: "ManropeExt", fonts: weights("latin-ext") });
// Names and addresses are never split with a hyphen.
Font.registerHyphenationCallback((word) => [word]);

/* Night blue for headings and links, as on the site. */
const RED = "#1d3461";
const INK = "#0f1626";
const MUTED = "#4b5568";
const LINE = "#dde2eb";
const BODY = ["Manrope", "ManropeExt"];
const SERIF = BODY;

const s = StyleSheet.create({
  page: { paddingTop: 44, paddingHorizontal: 52, paddingBottom: 64, fontFamily: BODY, fontSize: 10.5, lineHeight: 1.45, color: INK },
  wordmark: { fontFamily: SERIF, fontWeight: 700, fontSize: 13, color: RED },
  title: { fontFamily: SERIF, fontWeight: 700, fontSize: 27, lineHeight: 1.15, color: RED, marginTop: 26 },
  when: { marginTop: 8, color: MUTED, fontSize: 11.5 },
  stops: { marginTop: 22 },
  travel: { color: MUTED, marginLeft: 64, marginBottom: 12, fontSize: 9.5 },
  stop: { flexDirection: "row", borderTopWidth: 1, borderTopColor: LINE, paddingTop: 12, marginBottom: 12 },
  time: { width: 64, fontWeight: 600, fontSize: 13, color: RED },
  body: { flex: 1 },
  name: { fontWeight: 600, fontSize: 13 },
  muted: { color: MUTED },
  why: { marginTop: 5 },
  links: { flexDirection: "row", gap: 16, marginTop: 6 },
  link: { color: RED, textDecoration: "underline" },
  booked: { color: RED, fontWeight: 600 },
  footer: { position: "absolute", left: 52, right: 52, bottom: 30, flexDirection: "row", justifyContent: "space-between", fontSize: 8.5, color: MUTED },
});

function Stop({ stop }: { stop: PdfStop }) {
  return (
    <View wrap={false}>
      {stop.travel && <Text style={s.travel}>{stop.travel}</Text>}
      <View style={s.stop}>
        <Text style={s.time}>{stop.time ?? ""}</Text>
        <View style={s.body}>
          <Text style={s.name}>
            {stop.number}. {stop.name}
          </Text>
          <Text style={s.muted}>{[stop.label, stop.hours].filter(Boolean).join(" · ")}</Text>
          <Text style={s.muted}>{stop.address}</Text>
          <Text style={s.why}>{stop.why}</Text>
          <View style={s.links}>
            {stop.isBooked && <Text style={s.booked}>Booked</Text>}
            <Link src={stop.mapsUrl} style={s.link}>
              Open in Google Maps
            </Link>
            {stop.websiteUrl && (
              <Link src={stop.websiteUrl} style={s.link}>
                Website
              </Link>
            )}
          </View>
          {stop.alternatives.length > 0 && (
            <Text style={[s.muted, { marginTop: 6 }]}>
              Or try{" "}
              {stop.alternatives.map((alt, i) => (
                <Text key={alt.mapsUrl}>
                  {i > 0 ? ", " : ""}
                  <Link src={alt.mapsUrl} style={s.link}>
                    {alt.name}
                  </Link>
                </Text>
              ))}
            </Text>
          )}
        </View>
      </View>
    </View>
  );
}

function PlanDocument({ content }: { content: PdfContent }) {
  return (
    <Document title={content.title} author="Somewhere Good" creator="Somewhere Good" producer="Somewhere Good" language="en">
      <Page size="A4" style={s.page}>
        <Text style={s.wordmark}>Somewhere Good</Text>
        <Text style={s.title}>{content.title}</Text>
        <Text style={s.when}>{content.when}</Text>
        <View style={s.stops}>
          {content.stops.map((stop) => (
            <Stop key={`${stop.number}-${stop.name}`} stop={stop} />
          ))}
        </View>
        <View style={s.footer} fixed>
          <Text>Places from Google Maps. Opening times can change, so check before you go.</Text>
          <Text render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}

export function renderPlanPdf(content: PdfContent): Promise<Buffer> {
  return renderToBuffer(<PlanDocument content={content} />);
}
