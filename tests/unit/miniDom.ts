import type { DomDocumentLike, DomElementLike, DomNodeLike } from "@/lib/booking/agent/snapshot";

/**
 * A very small HTML reader for the snapshot tests: enough for tidy fixture
 * markup (tags, quoted attributes, text), nothing a real parser forgives.
 */

const VOID_TAGS = ["input", "br", "hr", "img", "meta", "link"];
const TOKEN = /<!--[\s\S]*?-->|<\/([a-zA-Z0-9-]+)\s*>|<([a-zA-Z0-9-]+)((?:\s+[^\s=>/]+(?:="[^"]*")?)*)\s*\/?>|[^<]+/g;
const ATTRIBUTE = /([^\s=>/]+)(?:="([^"]*)")?/g;

class MiniElement implements DomElementLike {
  readonly nodeType = 1;
  readonly nodeValue = null;
  readonly childNodes: DomNodeLike[] = [];
  private readonly attributes = new Map<string, string>();

  constructor(
    readonly tagName: string,
    attributeText: string,
  ) {
    for (const match of attributeText.matchAll(ATTRIBUTE)) this.attributes.set(match[1].toLowerCase(), match[2] ?? "");
  }

  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }

  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }

  removeAttribute(name: string): void {
    this.attributes.delete(name);
  }
}

function textNode(value: string): DomNodeLike {
  return { nodeType: 3, nodeValue: value, childNodes: [] };
}

export interface MiniDocument extends DomDocumentLike {
  /** Finds the first element carrying an attribute, for assertions on tagging. */
  find(attribute: string, value?: string): DomElementLike | null;
}

function findIn(node: DomNodeLike, attribute: string, value?: string): DomElementLike | null {
  if (!(node instanceof MiniElement)) return null;
  const own = node.getAttribute(attribute);
  if (own !== null && (value === undefined || own === value)) return node;
  for (const child of node.childNodes) {
    const found = findIn(child, attribute, value);
    if (found) return found;
  }
  return null;
}

export function parseHtml(html: string, pathname = "/practice/test"): MiniDocument {
  const root = new MiniElement("HTML", "");
  const stack: MiniElement[] = [root];
  for (const match of html.matchAll(TOKEN)) {
    const [token, closing, opening, attributeText] = match;
    const parent = stack[stack.length - 1];
    if (closing) {
      if (stack.length > 1) stack.pop();
    } else if (opening) {
      const element = new MiniElement(opening.toUpperCase(), attributeText ?? "");
      parent.childNodes.push(element);
      if (!VOID_TAGS.includes(opening.toLowerCase()) && !token.endsWith("/>")) stack.push(element);
    } else if (!token.startsWith("<!--")) {
      parent.childNodes.push(textNode(token));
    }
  }
  return { documentElement: root, location: { pathname }, find: (attribute, value) => findIn(root, attribute, value) };
}
