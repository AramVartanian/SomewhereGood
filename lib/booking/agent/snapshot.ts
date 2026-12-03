import type { PageSnapshot, SnapshotElement, SnapshotOption } from "./browser";
import { PRACTICE_STEPS, type PracticeStep } from "@/lib/booking/types";
import { personalKind } from "./guard";

/**
 * Page snapshots in two halves. `walkPage` runs inside the page (one call per
 * frame) and returns plain data; `buildSnapshot` turns that data into the
 * outline the model reads. Both work on plain objects, so they are tested
 * without a browser.
 */

export const REF_ATTRIBUTE = "data-agent-ref";
export const MAX_OUTLINE_CHARS = 12_000;

/* ---------- The minimal DOM the walker needs ---------- */

export interface DomNodeLike {
  readonly nodeType: number;
  readonly nodeValue: string | null;
  readonly childNodes: ArrayLike<DomNodeLike>;
}

export interface DomElementLike extends DomNodeLike {
  readonly tagName: string;
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
  readonly value?: unknown;
  readonly checked?: unknown;
  readonly disabled?: unknown;
  matches?: (selector: string) => boolean;
}

export interface DomStyleLike {
  readonly display: string;
  readonly visibility: string;
}

export interface DomDocumentLike {
  readonly documentElement: DomElementLike | null;
  readonly location: { readonly pathname: string };
  readonly defaultView?: { getComputedStyle?: (element: never) => DomStyleLike } | null;
}

/* ---------- What the walker returns ---------- */

export interface RawElement {
  ref: string;
  role: string;
  name: string;
  value: string | null;
  inputType: string | null;
  checked: boolean | null;
  selected: boolean;
  disabled: boolean;
  options: SnapshotOption[] | null;
  dataPersonal: string | null;
  autocomplete: string | null;
  finalConfirm: boolean;
}

export type RawItem =
  | { kind: "heading"; level: number; text: string }
  | { kind: "text"; text: string }
  | { kind: "element"; element: RawElement }
  | { kind: "frame"; ref: string; name: string };

export interface WalkResult {
  path: string;
  step: string | null;
  items: RawItem[];
  /** The next free ref number, so refs stay unique across frames and snapshots. */
  next: number;
}

/** Walk the whole document, or look up the current facts of one tagged element. */
export type WalkRequest = { start: number } | { describe: string };

/**
 * Runs inside the page. It is sent to the browser as source text, so it must
 * stay self-contained: no imports and no references to anything outside its
 * own body. That is also why its helpers are nested here.
 */
export function walkPage(doc: DomDocumentLike, request: WalkRequest): WalkResult | RawElement | null {
  interface Ctx {
    label: string;
    inLabel: boolean;
    final: boolean;
    personal: string | null;
  }
  const REF = "data-agent-ref";
  const SKIPPED = ["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "SVG", "HEAD", "OPTION", "OPTGROUP"];
  const BLOCKS = ["ADDRESS", "ARTICLE", "ASIDE", "BODY", "BR", "DD", "DETAILS", "DIV", "DL", "DT", "FIELDSET", "FOOTER", "FORM", "HEADER", "HR", "LABEL", "LEGEND", "LI", "MAIN", "NAV", "OL", "P", "SECTION", "TABLE", "TD", "TH", "TR", "UL"];
  const BUTTON_TYPES = ["button", "submit", "reset", "image"];
  const ROLES = ["button", "link", "checkbox", "radio", "textbox", "combobox", "switch", "tab", "option", "menuitem"];
  const MAX_TEXT = 300;
  const MAX_VALUE = 100;

  const items: RawItem[] = [];
  const labels: Record<string, string> = {};
  const byId: Record<string, DomElementLike> = {};
  let counter = "start" in request ? request.start : 0;
  let step: string | null = null;
  let pending = "";

  const isElement = (node: DomNodeLike): node is DomElementLike => node.nodeType === 1;
  const tagOf = (el: DomElementLike): string => el.tagName.toUpperCase();
  const attr = (el: DomElementLike, name: string): string | null => el.getAttribute(name);
  const clean = (text: string): string => text.replace(/\s+/g, " ").trim();
  const children = (node: DomNodeLike): DomNodeLike[] => Array.from(node.childNodes);
  const styleOf = (el: DomElementLike): DomStyleLike | null => {
    const view = doc.defaultView;
    return view && typeof view.getComputedStyle === "function" ? view.getComputedStyle(el as never) : null;
  };
  const rendered = (el: DomElementLike): boolean => {
    if (attr(el, "hidden") !== null || attr(el, "aria-hidden") === "true") return false;
    const style = styleOf(el);
    return style ? style.display !== "none" : !/display\s*:\s*none/i.test(attr(el, "style") ?? "");
  };
  const shown = (el: DomElementLike): boolean => {
    const style = styleOf(el);
    return style ? style.visibility !== "hidden" && style.visibility !== "collapse" : !/visibility\s*:\s*hidden/i.test(attr(el, "style") ?? "");
  };
  const textOf = (node: DomNodeLike): string => {
    if (node.nodeType === 3) return node.nodeValue ?? "";
    if (!isElement(node)) return "";
    const tag = tagOf(node);
    if (SKIPPED.includes(tag) || tag === "SELECT" || tag === "TEXTAREA" || !rendered(node)) return "";
    return children(node).map(textOf).join(" ");
  };
  const hasDeep = (node: DomNodeLike, name: string): boolean =>
    isElement(node) && (attr(node, name) !== null || children(node).some((child) => hasDeep(child, name)));
  const inputType = (el: DomElementLike): string => (attr(el, "type") ?? "text").toLowerCase();

  const roleOf = (el: DomElementLike): string | null => {
    const tag = tagOf(el);
    if (tag === "BUTTON" || tag === "SUMMARY") return "button";
    if (tag === "A") return attr(el, "href") !== null ? "link" : null;
    if (tag === "SELECT") return "combobox";
    if (tag === "TEXTAREA") return "textbox";
    if (tag === "INPUT") {
      const type = inputType(el);
      if (type === "hidden") return null;
      if (type === "checkbox" || type === "radio") return type;
      return BUTTON_TYPES.includes(type) ? "button" : "textbox";
    }
    const explicit = (attr(el, "role") ?? "").toLowerCase();
    return ROLES.includes(explicit) ? explicit : null;
  };

  const nameOf = (el: DomElementLike, wrapLabel: string): string => {
    const aria = clean(attr(el, "aria-label") ?? "");
    if (aria) return aria;
    const labelledBy = (attr(el, "aria-labelledby") ?? "").split(/\s+/).filter(Boolean);
    const referenced = clean(labelledBy.map((id) => (byId[id] ? textOf(byId[id]) : "")).join(" "));
    if (referenced) return referenced;
    const tag = tagOf(el);
    if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") {
      const id = attr(el, "id");
      const label = (id !== null && labels[id]) || wrapLabel;
      if (label) return label;
      if (tag === "INPUT" && BUTTON_TYPES.includes(inputType(el))) return clean(attr(el, "value") ?? attr(el, "alt") ?? "");
      return clean(attr(el, "placeholder") ?? attr(el, "title") ?? attr(el, "name") ?? "");
    }
    return clean(textOf(el)) || clean(attr(el, "title") ?? "");
  };

  const optionsOf = (el: DomElementLike): SnapshotOption[] =>
    children(el).flatMap((child): SnapshotOption[] => {
      if (!isElement(child)) return [];
      if (tagOf(child) === "OPTGROUP") return optionsOf(child);
      if (tagOf(child) !== "OPTION") return [];
      const label = clean(children(child).map((n) => n.nodeValue ?? "").join(" "));
      return [{ value: attr(child, "value") ?? label, label, disabled: attr(child, "disabled") !== null }];
    });

  const selectedValue = (el: DomElementLike, options: SnapshotOption[]): string => {
    if (typeof el.value === "string") return el.value;
    const marked = children(el).find((child) => isElement(child) && attr(child, "selected") !== null);
    if (marked && isElement(marked)) return attr(marked, "value") ?? clean(textOf(marked));
    return options[0]?.value ?? "";
  };

  const isDisabled = (el: DomElementLike): boolean => {
    if (el.disabled === true || attr(el, "disabled") !== null || attr(el, "aria-disabled") === "true") return true;
    try {
      return typeof el.matches === "function" && el.matches(":disabled");
    } catch {
      return false;
    }
  };

  const isSelected = (el: DomElementLike): boolean => {
    const current = attr(el, "aria-current");
    return attr(el, "aria-pressed") === "true" || attr(el, "aria-selected") === "true" || (current !== null && current !== "false");
  };

  const describe = (el: DomElementLike, role: string, ctx: Ctx, ref: string): RawElement => {
    const tag = tagOf(el);
    const options = tag === "SELECT" ? optionsOf(el) : null;
    const isToggle = role === "checkbox" || role === "radio" || role === "switch";
    const isText = role === "textbox";
    const rawValue = typeof el.value === "string" ? el.value : (attr(el, "value") ?? "");
    const type = tag === "INPUT" ? inputType(el) : null;
    return {
      ref,
      role,
      name: nameOf(el, ctx.label).slice(0, MAX_TEXT),
      value: options ? selectedValue(el, options) : isText ? rawValue.slice(0, MAX_VALUE) : null,
      inputType: type !== null && type !== "text" && isText ? type : null,
      checked: isToggle ? (typeof el.checked === "boolean" ? el.checked : attr(el, "checked") !== null || attr(el, "aria-checked") === "true") : null,
      selected: isSelected(el),
      disabled: isDisabled(el),
      options,
      dataPersonal: attr(el, "data-personal") ?? ctx.personal,
      autocomplete: attr(el, "autocomplete"),
      finalConfirm: ctx.final || hasDeep(el, "data-final-confirm"),
    };
  };

  const index = (node: DomNodeLike): void => {
    if (!isElement(node)) return;
    const id = attr(node, "id");
    if (id !== null) byId[id] = node;
    const target = tagOf(node) === "LABEL" ? attr(node, "for") : null;
    if (target !== null) labels[target] = clean(textOf(node));
    children(node).forEach(index);
  };

  const flush = (): void => {
    const text = clean(pending);
    pending = "";
    if (text) items.push({ kind: "text", text: text.slice(0, MAX_TEXT) });
  };

  const tagRef = (el: DomElementLike): string => {
    counter += 1;
    el.setAttribute(REF, `e${counter}`);
    return `e${counter}`;
  };

  const inherit = (el: DomElementLike, ctx: Ctx): Ctx => {
    const isLabel = tagOf(el) === "LABEL";
    return {
      label: isLabel ? clean(textOf(el)) : ctx.label,
      inLabel: ctx.inLabel || isLabel,
      final: ctx.final || attr(el, "data-final-confirm") !== null,
      personal: attr(el, "data-personal") ?? ctx.personal,
    };
  };

  const visit = (node: DomNodeLike, ctx: Ctx, parentShown: boolean): void => {
    if (node.nodeType === 3) {
      if (!ctx.inLabel && parentShown) pending += ` ${node.nodeValue ?? ""}`;
      return;
    }
    if (!isElement(node)) return;
    const tag = tagOf(node);
    if (SKIPPED.includes(tag) || !rendered(node)) return;
    const stepValue = attr(node, "data-step");
    if (stepValue !== null && step === null) step = stepValue;
    const visible = shown(node);
    if (/^H[1-6]$/.test(tag)) {
      flush();
      const text = clean(textOf(node));
      if (text && visible) items.push({ kind: "heading", level: Number(tag.charAt(1)), text: text.slice(0, MAX_TEXT) });
      return;
    }
    if (tag === "IFRAME") {
      flush();
      if (visible) items.push({ kind: "frame", ref: tagRef(node), name: clean(attr(node, "title") ?? attr(node, "name") ?? "") });
      return;
    }
    const role = roleOf(node);
    if (role !== null) {
      flush();
      if (visible) items.push({ kind: "element", element: describe(node, role, ctx, tagRef(node)) });
      return;
    }
    if (attr(node, REF) !== null) node.removeAttribute(REF);
    const isBlock = BLOCKS.includes(tag);
    if (isBlock) flush();
    const inner = inherit(node, ctx);
    children(node).forEach((child) => visit(child, inner, visible));
    if (isBlock) flush();
  };

  const find = (node: DomNodeLike, ref: string, ctx: Ctx): RawElement | null => {
    if (!isElement(node)) return null;
    if (attr(node, REF) === ref) return describe(node, roleOf(node) ?? "", ctx, ref);
    const inner = inherit(node, ctx);
    for (const child of children(node)) {
      const found = find(child, ref, inner);
      if (found) return found;
    }
    return null;
  };

  const root = doc.documentElement;
  const top: Ctx = { label: "", inLabel: false, final: false, personal: null };
  if (!root) return "describe" in request ? null : { path: doc.location.pathname, step: null, items: [], next: counter };
  if ("describe" in request) return find(root, request.describe, top);
  index(root);
  visit(root, top, true);
  flush();
  return { path: doc.location.pathname, step, items, next: counter };
}

/* ---------- From walker data to the outline ---------- */

/** One frame's walk. The top page has no parent ref; an iframe names the ref of its element. */
export interface FrameWalk {
  walk: WalkResult;
  parentRef: string | null;
}

export function toSnapshotElement(raw: RawElement): SnapshotElement {
  return {
    ref: raw.ref,
    role: raw.role,
    name: raw.name,
    value: raw.value,
    inputType: raw.inputType,
    checked: raw.checked,
    selected: raw.selected,
    disabled: raw.disabled,
    options: raw.options,
    personal: personalKind({ dataPersonal: raw.dataPersonal, autocomplete: raw.autocomplete, inputType: raw.inputType }),
    finalConfirm: raw.finalConfirm,
  };
}

/** The facts the guard relies on, as one string. A change means the element is no longer what was read. */
export function safetyFingerprint(raw: RawElement): string {
  return JSON.stringify([raw.role, raw.disabled, raw.dataPersonal, raw.autocomplete, raw.inputType, raw.finalConfirm]);
}

function optionText(option: SnapshotOption): string {
  const label = option.label === option.value ? option.label : `${option.label} [${option.value}]`;
  return option.disabled ? `${label} (disabled)` : label;
}

export function elementLine(element: SnapshotElement): string {
  const states = [
    element.disabled ? "disabled" : null,
    element.checked === null ? null : element.checked ? "checked" : "unchecked",
    element.selected ? "selected" : null,
    element.personal ? `personal: ${element.personal}` : null,
    element.finalConfirm ? "final confirm" : null,
  ].filter((s): s is string => s !== null);
  const parts = [
    `[${element.ref}] ${element.role} ${JSON.stringify(element.name)}`,
    element.inputType ? `type=${element.inputType}` : null,
    element.value === null ? null : `value=${JSON.stringify(element.value)}`,
    states.length > 0 ? `(${states.join(", ")})` : null,
    element.options ? `options: ${element.options.map(optionText).join(" | ")}` : null,
  ];
  return parts.filter((p): p is string => p !== null).join(" ");
}

function frameLines(frame: FrameWalk, all: FrameWalk[], indent: string): string[] {
  return frame.walk.items.flatMap((item): string[] => {
    if (item.kind === "heading") return [`${indent}${"#".repeat(item.level)} ${item.text}`];
    if (item.kind === "text") return [`${indent}${item.text}`];
    if (item.kind === "element") return [`${indent}${elementLine(toSnapshotElement(item.element))}`];
    const child = all.find((f) => f.parentRef === item.ref);
    const title = `${indent}frame ${JSON.stringify(item.name)}`;
    if (!child) return [`${title} (content not readable)`];
    return [`${title} at ${child.walk.path}:`, ...frameLines(child, all, `${indent}  `)];
  });
}

function capLines(lines: string[]): { text: string; truncated: boolean } {
  const kept: string[] = [];
  let size = 0;
  for (const line of lines) {
    if (size + line.length + 1 > MAX_OUTLINE_CHARS) break;
    kept.push(line);
    size += line.length + 1;
  }
  if (kept.length === lines.length) return { text: kept.join("\n"), truncated: false };
  const note = `[Outline cut at ${MAX_OUTLINE_CHARS} characters: ${lines.length - kept.length} more lines are not shown.]`;
  return { text: [...kept, note].join("\n"), truncated: true };
}

function stepRank(step: string): number {
  return PRACTICE_STEPS.indexOf(step as PracticeStep);
}

/**
 * The step of the booking flow. The flow may live in an iframe while the page
 * around it carries a step of its own (the widget site's homepage says "start"),
 * so the furthest known step among the page and its frames is the flow's step.
 * A step outside the known list only counts when nothing known is there.
 */
function flowStep(main: FrameWalk, frames: readonly FrameWalk[]): string | null {
  const steps = [main, ...frames.filter((f) => f !== main)].flatMap((f) => (f.walk.step === null ? [] : [f.walk.step]));
  const known = steps.filter((s) => stepRank(s) !== -1);
  if (known.length === 0) return steps[0] ?? null;
  return known.reduce((best, next) => (stepRank(next) > stepRank(best) ? next : best));
}

/** Joins the walks of the top page and its same-origin frames into one snapshot. */
export function buildSnapshot(frames: FrameWalk[]): PageSnapshot {
  const main = frames.find((f) => f.parentRef === null);
  if (!main) return { path: "", step: null, text: "Page: (nothing readable)", elements: [], truncated: false };
  const step = flowStep(main, frames);
  const elements = frames.flatMap((f) => f.walk.items.flatMap((item) => (item.kind === "element" ? [toSnapshotElement(item.element)] : [])));
  const header = [`Page: ${main.walk.path}`, `Step: ${step ?? "unknown"}`];
  const { text, truncated } = capLines([...header, ...frameLines(main, frames, "")]);
  return { path: main.walk.path, step, text, elements, truncated };
}
