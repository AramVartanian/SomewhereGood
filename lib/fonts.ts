/*
 * Temporary: the secondary font is being chosen on the real page. Until one is picked,
 * non-production builds load four candidates and a visitor can switch with ?font=<name>
 * (remembered in localStorage). Once the owner chooses, keep that one font and delete this switch.
 */

export const FONT_NAMES = ["inter", "figtree", "instrument", "source"] as const;
export type FontName = (typeof FONT_NAMES)[number];

export const DEFAULT_FONT: FontName = "figtree";
export const FONT_STORAGE_KEY = "sg:font";

export function isFontName(value: unknown): value is FontName {
  return typeof value === "string" && (FONT_NAMES as readonly string[]).includes(value);
}

/** The switch exists everywhere except Vercel production. */
export function isFontSwitchEnabled(vercelEnv: string | undefined): boolean {
  return vercelEnv !== "production";
}

/**
 * Runs in the head before paint: a valid ?font= wins and is remembered, else the remembered
 * choice, else the server-rendered default stays. Values are checked against FONT_NAMES.
 */
export function fontChoiceScript(): string {
  const names = JSON.stringify(FONT_NAMES);
  const key = JSON.stringify(FONT_STORAGE_KEY);
  return `(function(){try{var n=${names};var p=new URLSearchParams(window.location.search).get("font");var f=null;if(p&&n.indexOf(p)!==-1){f=p;localStorage.setItem(${key},p);}else{var s=localStorage.getItem(${key});if(s&&n.indexOf(s)!==-1)f=s;}if(f)document.documentElement.setAttribute("data-font",f);}catch(e){}})();`;
}
