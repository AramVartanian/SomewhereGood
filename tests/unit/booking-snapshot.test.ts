import { describe, expect, it } from "vitest";
import {
  buildSnapshot,
  elementLine,
  MAX_OUTLINE_CHARS,
  safetyFingerprint,
  toSnapshotElement,
  walkPage,
  type RawElement,
  type RawItem,
  type WalkResult,
} from "@/lib/booking/agent/snapshot";
import { parseHtml } from "./miniDom";

function walk(html: string, start = 0, path?: string): WalkResult {
  const result = walkPage(parseHtml(html, path), { start });
  if (!result || !("items" in result)) throw new Error("expected a walk result");
  return result;
}

function elements(result: WalkResult): RawElement[] {
  return result.items.flatMap((item) => (item.kind === "element" ? [item.element] : []));
}

const TIME_STEP = `
<main>
  <h1>Osteria Prova</h1>
  <div data-step="time">
    <h2>Choose a time</h2>
    <p>Table for <strong>4</strong> on 12 December</p>
    <button aria-pressed="true">18:00</button>
    <button disabled>18:15 sold out</button>
    <button>18:30</button>
  </div>
</main>`;

const DETAILS_STEP = `
<form data-step="details">
  <h2>Your details</h2>
  <label for="n">Full name</label><input id="n" autocomplete="name" data-personal="name">
  <label>Email <input type="email" autocomplete="email" data-personal="email" value="a@b.test"></label>
  <label for="t">Phone</label><input id="t" type="tel" autocomplete="tel" data-personal="phone">
  <label for="c">Card number</label><input id="c" autocomplete="cc-number" data-personal="card">
  <label><input type="checkbox"> I accept the terms</label>
  <label for="g">Guests</label>
  <select id="g"><option value="2">2 guests</option><option value="4" selected>4 guests</option><option disabled>9 or more</option></select>
  <textarea aria-label="Notes" placeholder="Anything else"></textarea>
  <button data-final-confirm>Confirm booking</button>
</form>`;

describe("walkPage", () => {
  it("lists headings, text and controls in reading order with fresh refs", () => {
    const result = walk(TIME_STEP);

    expect(result.step).toBe("time");
    expect(result.path).toBe("/practice/test");
    expect(result.items.map((item: RawItem) => (item.kind === "element" ? `${item.element.ref}:${item.element.name}` : `${item.kind}:${"text" in item ? item.text : ""}`))).toEqual([
      "heading:Osteria Prova",
      "heading:Choose a time",
      "text:Table for 4 on 12 December",
      "e1:18:00",
      "e2:18:15 sold out",
      "e3:18:30",
    ]);
    expect(result.next).toBe(3);
  });

  it("reports disabled and selected state of buttons", () => {
    const [chosen, soldOut, free] = elements(walk(TIME_STEP));

    expect(chosen).toMatchObject({ role: "button", selected: true, disabled: false });
    expect(soldOut).toMatchObject({ disabled: true, selected: false });
    expect(free).toMatchObject({ disabled: false, selected: false });
  });

  it("names fields from their labels and carries the personal markers", () => {
    const fields = elements(walk(DETAILS_STEP));

    expect(fields.map((f) => [f.role, f.name, f.dataPersonal, f.autocomplete])).toEqual([
      ["textbox", "Full name", "name", "name"],
      ["textbox", "Email", "email", "email"],
      ["textbox", "Phone", "phone", "tel"],
      ["textbox", "Card number", "card", "cc-number"],
      ["checkbox", "I accept the terms", null, null],
      ["combobox", "Guests", null, null],
      ["textbox", "Notes", null, null],
      ["button", "Confirm booking", null, null],
    ]);
    expect(fields[1]).toMatchObject({ value: "a@b.test", inputType: "email" });
    expect(fields[4].checked).toBe(false);
  });

  it("lists the options of a select with the chosen value", () => {
    const select = elements(walk(DETAILS_STEP)).find((f) => f.role === "combobox");

    expect(select?.value).toBe("4");
    expect(select?.options).toEqual([
      { value: "2", label: "2 guests", disabled: false },
      { value: "4", label: "4 guests", disabled: false },
      { value: "9 or more", label: "9 or more", disabled: true },
    ]);
  });

  it("marks the final confirm on the button, on a wrapper and on a child", () => {
    const html = `
      <button data-final-confirm>Confirm</button>
      <div data-final-confirm><button>Confirm in wrapper</button></div>
      <button><span data-final-confirm>Confirm in child</span></button>
      <button>Back</button>`;

    const flags = elements(walk(html)).map((e) => e.finalConfirm);

    expect(flags).toEqual([true, true, true, false]);
  });

  it("inherits data-personal from a wrapping element", () => {
    const [field] = elements(walk(`<div data-personal="phone"><input aria-label="Mobile"></div>`));

    expect(field.dataPersonal).toBe("phone");
  });

  it("leaves out hidden, aria-hidden, script and hidden inputs", () => {
    const html = `
      <button hidden>Gone</button>
      <div style="display: none"><button>Also gone</button></div>
      <div aria-hidden="true"><button>Decoration</button></div>
      <button style="visibility:hidden">Invisible</button>
      <script>var label = "Not page text";</script>
      <input type="hidden" value="secret">
      <button>Stay</button>`;

    expect(elements(walk(html)).map((e) => e.name)).toEqual(["Stay"]);
  });

  it("uses the browser's computed style when the document offers one", () => {
    const doc = parseHtml(`<div class="off"><button>Hidden by CSS</button></div><button class="ghost">Ghost</button><button>Seen</button>`);
    const view = {
      getComputedStyle: (el: { getAttribute(name: string): string | null }) => ({
        display: el.getAttribute("class") === "off" ? "none" : "block",
        visibility: el.getAttribute("class") === "ghost" ? "hidden" : "visible",
      }),
    };

    const result = walkPage({ ...doc, defaultView: view as never }, { start: 0 }) as WalkResult;

    expect(elements(result).map((e) => e.name)).toEqual(["Seen"]);
  });

  it("reads roles for links, input buttons, radios and explicit roles", () => {
    const html = `
      <a href="/practice/x">Next month</a>
      <a>Not a link</a>
      <input type="submit" value="Search">
      <input type="radio" aria-label="Lunch" checked>
      <div role="button" aria-disabled="true">Fake button</div>
      <span id="lbl">Party</span><input aria-labelledby="lbl" type="number" value="2">
      <input placeholder="Promo code">`;

    expect(elements(walk(html)).map((e) => [e.role, e.name])).toEqual([
      ["link", "Next month"],
      ["button", "Search"],
      ["radio", "Lunch"],
      ["button", "Fake button"],
      ["textbox", "Party"],
      ["textbox", "Promo code"],
    ]);
    expect(elements(walk(html))[2].checked).toBe(true);
    expect(elements(walk(html))[3].disabled).toBe(true);
    expect(elements(walk(html))[4]).toMatchObject({ inputType: "number", value: "2" });
  });

  it("tags each control with its ref and clears refs that no longer apply", () => {
    const doc = parseHtml(`<div data-agent-ref="e9"><button>Go</button></div><iframe title="Booking"></iframe>`);

    const result = walkPage(doc, { start: 40 }) as WalkResult;

    expect(doc.find("data-agent-ref", "e9")).toBeNull();
    expect(doc.find("data-agent-ref", "e41")?.tagName).toBe("BUTTON");
    expect(result.items[1]).toEqual({ kind: "frame", ref: "e42", name: "Booking" });
    expect(result.next).toBe(42);
  });

  it("describes one tagged element again with its current facts", () => {
    const doc = parseHtml(`<div data-final-confirm><button>Confirm</button></div><button>Back</button>`);
    walkPage(doc, { start: 0 });

    const confirm = walkPage(doc, { describe: "e1" }) as RawElement;
    const missing = walkPage(doc, { describe: "e77" });

    expect(confirm).toMatchObject({ ref: "e1", role: "button", finalConfirm: true });
    expect(missing).toBeNull();
  });

  it("returns an empty walk for a document without a root", () => {
    const empty = { documentElement: null, location: { pathname: "/practice/none" } };

    expect(walkPage(empty, { start: 3 })).toEqual({ path: "/practice/none", step: null, items: [], next: 3 });
    expect(walkPage(empty, { describe: "e1" })).toBeNull();
  });
});

describe("buildSnapshot", () => {
  it("writes the outline the model reads", () => {
    const snapshot = buildSnapshot([{ walk: walk(TIME_STEP, 0, "/practice/slots"), parentRef: null }]);

    expect(snapshot.text).toBe(
      [
        "Page: /practice/slots",
        "Step: time",
        "# Osteria Prova",
        "## Choose a time",
        "Table for 4 on 12 December",
        '[e1] button "18:00" (selected)',
        '[e2] button "18:15 sold out" (disabled)',
        '[e3] button "18:30"',
      ].join("\n"),
    );
    expect(snapshot).toMatchObject({ path: "/practice/slots", step: "time", truncated: false });
    expect(snapshot.elements.map((e) => e.ref)).toEqual(["e1", "e2", "e3"]);
  });

  it("marks personal fields, the final confirm, values and options on their lines", () => {
    const snapshot = buildSnapshot([{ walk: walk(DETAILS_STEP), parentRef: null }]);
    const lines = snapshot.text.split("\n");

    expect(lines).toContain('[e1] textbox "Full name" value="" (personal: name)');
    expect(lines).toContain('[e2] textbox "Email" type=email value="a@b.test" (personal: email)');
    expect(lines).toContain('[e4] textbox "Card number" value="" (personal: card)');
    expect(lines).toContain('[e5] checkbox "I accept the terms" (unchecked)');
    expect(lines).toContain('[e6] combobox "Guests" value="4" options: 2 guests [2] | 4 guests [4] | 9 or more (disabled)');
    expect(lines).toContain('[e8] button "Confirm booking" (final confirm)');
    expect(snapshot.elements.find((e) => e.ref === "e8")?.finalConfirm).toBe(true);
    expect(snapshot.elements.find((e) => e.ref === "e3")?.personal).toBe("phone");
  });

  it("nests a same-origin frame under its frame line and takes the step from it", () => {
    const main = walk(`<h1>Casa Esempio</h1><iframe title="Book a table"></iframe><iframe title="Map"></iframe>`, 0, "/practice/widget");
    const frame = walk(`<div data-step="party"><h2>How many guests?</h2><button>2</button></div>`, main.next, "/practice/widget/frame");

    const snapshot = buildSnapshot([
      { walk: main, parentRef: null },
      { walk: frame, parentRef: "e1" },
    ]);

    expect(snapshot.text).toBe(
      [
        "Page: /practice/widget",
        "Step: party",
        "# Casa Esempio",
        'frame "Book a table" at /practice/widget/frame:',
        "  ## How many guests?",
        '  [e3] button "2"',
        'frame "Map" (content not readable)',
      ].join("\n"),
    );
    expect(snapshot.elements.map((e) => e.ref)).toEqual(["e3"]);
  });

  it("takes the frame's step when the homepage around it carries its own", () => {
    const main = walk(`<main data-step="start"><h1>Casa Esempio</h1><button>Book a table</button></main><iframe title="Book a table"></iframe>`, 0, "/practice/widget");
    const frame = walk(`<section data-step="details"><h2>Your details</h2></section>`, main.next, "/practice/widget/frame");

    const snapshot = buildSnapshot([
      { walk: main, parentRef: null },
      { walk: frame, parentRef: "e2" },
    ]);

    expect(snapshot.step).toBe("details");
    expect(snapshot.text.split("\n")[1]).toBe("Step: details");
  });

  it("reports the furthest step among the page and its frames, in either order", () => {
    const main = walk(`<main data-step="time"><iframe title="Summary"></iframe></main>`, 0, "/practice/widget");
    const frame = walk(`<section data-step="party"></section>`, main.next, "/practice/widget/frame");

    const snapshot = buildSnapshot([
      { walk: frame, parentRef: "e1" },
      { walk: main, parentRef: null },
    ]);

    expect(snapshot.step).toBe("time");
  });

  it("keeps a step it does not know only when no known step is on the page", () => {
    const odd = walk(`<main data-step="lobby"><iframe title="Book"></iframe></main>`, 0, "/practice/widget");
    const frame = walk(`<section data-step="party"></section>`, odd.next, "/practice/widget/frame");
    const blank = walk(`<section></section>`, odd.next, "/practice/widget/frame");

    expect(buildSnapshot([{ walk: odd, parentRef: null }, { walk: frame, parentRef: "e1" }]).step).toBe("party");
    expect(buildSnapshot([{ walk: odd, parentRef: null }, { walk: blank, parentRef: "e1" }]).step).toBe("lobby");
  });

  it("cuts a long outline at the cap and says so", () => {
    const many = Array.from({ length: 800 }, (_, i) => `<p>Line number ${i} of a very long page of text</p>`).join("");

    const snapshot = buildSnapshot([{ walk: walk(many), parentRef: null }]);

    expect(snapshot.truncated).toBe(true);
    expect(snapshot.text.length).toBeLessThanOrEqual(MAX_OUTLINE_CHARS + 120);
    expect(snapshot.text).toMatch(/\[Outline cut at 12000 characters: \d+ more lines are not shown\.\]$/);
  });

  it("returns a readable placeholder when no page could be read", () => {
    expect(buildSnapshot([])).toMatchObject({ step: null, elements: [], truncated: false });
  });
});

describe("element facts", () => {
  const raw: RawElement = {
    ref: "e1",
    role: "textbox",
    name: 'Say "hi"',
    value: "x",
    inputType: null,
    checked: null,
    selected: false,
    disabled: false,
    options: null,
    dataPersonal: null,
    autocomplete: null,
    finalConfirm: false,
  };

  it("quotes names so page text cannot break the line format", () => {
    expect(elementLine(toSnapshotElement(raw))).toBe('[e1] textbox "Say \\"hi\\"" value="x"');
  });

  it("changes the fingerprint when a safety fact changes, not when the name does", () => {
    expect(safetyFingerprint({ ...raw, name: "Other" })).toBe(safetyFingerprint(raw));
    expect(safetyFingerprint({ ...raw, finalConfirm: true })).not.toBe(safetyFingerprint(raw));
    expect(safetyFingerprint({ ...raw, dataPersonal: "phone" })).not.toBe(safetyFingerprint(raw));
    expect(safetyFingerprint({ ...raw, disabled: true })).not.toBe(safetyFingerprint(raw));
  });
});
