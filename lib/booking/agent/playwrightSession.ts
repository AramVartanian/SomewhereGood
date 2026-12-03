import "server-only";
import { chromium, type Browser, type BrowserContext, type Frame, type Locator, type Page, type Route } from "playwright-core";
import { BrowserUnavailableError, REF_PATTERN, type ActionResult, type BrowserSession, type PageSnapshot } from "./browser";
import { buildSnapshot, REF_ATTRIBUTE, safetyFingerprint, walkPage, type FrameWalk, type RawElement, type WalkRequest, type WalkResult } from "./snapshot";

const ACTION_TIMEOUT_MS = 10_000;
/** How long to wait for the page to go quiet after an action before reading it anyway. */
const SETTLE_TIMEOUT_MS = 1_500;
/** No single call into the browser may take longer than this; past it the browser is shut down. */
export const HARD_TIMEOUT_MS = 15_000;
/** How long shutting the browser down may take before we stop waiting for it. */
const CLOSE_TIMEOUT_MS = 5_000;
const NO_CONTENT = 204;

const CHANGED = "The page changed since it was read, so nothing was done. Read the page again.";
const UNKNOWN = "No element with that ref is on the page. Read the page again.";
const TIMED_OUT = "The control did not respond in time. It may be hidden or covered.";
const FAILED = "The action could not be carried out.";
const STOPPED = "The browser did not answer in time and was stopped.";

export { BrowserUnavailableError };

export interface SessionOptions {
  /** The only origin the browser may talk to. */
  origin: string;
  /** Decides page and frame navigations; the guard's allowUrl in production. */
  allowNavigation: (url: string) => boolean;
  /** Cap for one call into the browser; HARD_TIMEOUT_MS unless a test shortens it. */
  hardTimeoutMs?: number;
}

function waitAtMost(work: Promise<unknown>, ms: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    const finish = (): void => {
      clearTimeout(timer);
      resolve();
    };
    work.then(finish, finish);
  });
}

/**
 * Source of the in-page call. The walker is sent as text, and some build
 * tools wrap nested functions in a `__name` helper that does not exist in the
 * page, so a no-op one is defined around it.
 */
function pageExpression(request: WalkRequest): string {
  return `(() => { const __name = (fn) => fn; return (${walkPage.toString()})(document, ${JSON.stringify(request)}); })()`;
}

function sameOrigin(url: string, origin: string): boolean {
  try {
    const target = new URL(url);
    const base = new URL(origin);
    if (target.protocol === "ws:" || target.protocol === "wss:") return target.host === base.host;
    return target.origin === base.origin;
  } catch {
    return false;
  }
}

function firstLine(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message.split("\n")[0] : fallback;
}

/** System Chrome first, as the repo's browser tests use; then a bundled Chromium when one is installed. */
async function launch(): Promise<Browser> {
  try {
    return await chromium.launch({ channel: "chrome", headless: true });
  } catch {
    try {
      return await chromium.launch({ headless: true });
    } catch (error: unknown) {
      throw new BrowserUnavailableError(firstLine(error, "No browser could be started"));
    }
  }
}

/**
 * Every request the page makes passes here. Other origins are cut off. A page
 * or frame navigation the guard does not allow is answered with "no content",
 * which keeps the browser on the page it is on instead of an error page.
 */
async function decideRequest(route: Route, options: SessionOptions): Promise<void> {
  const request = route.request();
  const url = request.url();
  if (request.isNavigationRequest()) {
    if (options.allowNavigation(url)) await route.continue();
    else await route.fulfill({ status: NO_CONTENT });
    return;
  }
  if (sameOrigin(url, options.origin)) await route.continue();
  else await route.abort("blockedbyclient");
}

async function newContext(browser: Browser, options: SessionOptions): Promise<BrowserContext> {
  // A fresh context is its own profile: no cookies, storage or cache from any other run.
  const context = await browser.newContext({ serviceWorkers: "block", acceptDownloads: false });
  context.setDefaultTimeout(ACTION_TIMEOUT_MS);
  context.setDefaultNavigationTimeout(ACTION_TIMEOUT_MS);
  await context.route("**/*", (route) => decideRequest(route, options));
  await context.routeWebSocket(/.*/, (socket) => {
    if (sameOrigin(socket.url(), options.origin)) socket.connectToServer();
    else void socket.close();
  });
  return context;
}

class PlaywrightSession implements BrowserSession {
  private nextRef = 0;
  private frames = new Map<string, Frame>();
  private fingerprints = new Map<string, string>();
  private stopped = false;

  constructor(
    private readonly browser: Browser,
    private readonly context: BrowserContext,
    private readonly page: Page,
    private readonly options: SessionOptions,
  ) {}

  async goto(url: string): Promise<void> {
    if (!this.options.allowNavigation(url)) throw new Error("Navigation refused: address is not allowed");
    await this.bounded(() => this.page.goto(url, { waitUntil: "domcontentloaded" }));
    await this.settle();
  }

  async snapshot(): Promise<PageSnapshot> {
    const walks: FrameWalk[] = [];
    const frames = new Map<string, Frame>();
    const fingerprints = new Map<string, string>();
    for (const frame of this.page.frames()) {
      const walked = await this.walkFrame(frame);
      if (!walked) continue;
      walks.push(walked);
      for (const item of walked.walk.items) {
        if (item.kind !== "element") continue;
        frames.set(item.element.ref, frame);
        fingerprints.set(item.element.ref, safetyFingerprint(item.element));
      }
    }
    this.frames = frames;
    this.fingerprints = fingerprints;
    return buildSnapshot(walks);
  }

  click(ref: string): Promise<ActionResult> {
    return this.act(ref, (locator) => locator.click(), "Clicked.");
  }

  fill(ref: string, value: string): Promise<ActionResult> {
    return this.act(ref, (locator) => locator.fill(value), "Filled.");
  }

  select(ref: string, value: string): Promise<ActionResult> {
    return this.act(ref, (locator) => locator.selectOption(value), "Selected.");
  }

  async close(): Promise<void> {
    if (this.stopped) return;
    this.stopped = true;
    // A page stuck in a loop can keep the context from closing; the browser is closed either way.
    await waitAtMost(this.context.close(), CLOSE_TIMEOUT_MS);
    await waitAtMost(this.browser.close(), CLOSE_TIMEOUT_MS);
  }

  /**
   * Races one call into the browser against the hard timeout. A page stuck in
   * a script never answers an evaluate, so on expiry the browser is shut down
   * and the call fails; the run ends with a browser error instead of hanging.
   */
  private async bounded<T>(work: () => Promise<T>): Promise<T> {
    if (this.stopped) throw new BrowserUnavailableError(STOPPED);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const expiry = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        this.stopped = true;
        void waitAtMost(this.browser.close(), CLOSE_TIMEOUT_MS);
        reject(new BrowserUnavailableError(STOPPED));
      }, this.options.hardTimeoutMs ?? HARD_TIMEOUT_MS);
    });
    const running = work();
    // Once the browser is shut down the losing call rejects too; that rejection is already answered.
    running.catch(() => undefined);
    try {
      return await Promise.race([running, expiry]);
    } finally {
      clearTimeout(timer);
    }
  }

  /** One evaluate per frame. Frames on another origin, detached or unreadable are left out. */
  private async walkFrame(frame: Frame): Promise<FrameWalk | null> {
    if (frame.isDetached() || !sameOrigin(frame.url(), this.options.origin)) return null;
    const isMain = frame === this.page.mainFrame();
    try {
      const parentRef = isMain ? null : await this.frameRef(frame);
      if (!isMain && parentRef === null) return null;
      const walk = await this.bounded(() => frame.evaluate<WalkResult>(pageExpression({ start: this.nextRef })));
      this.nextRef = walk.next;
      return { walk, parentRef };
    } catch (error: unknown) {
      // A frame that navigated or went away mid-read is left out; the next snapshot picks it up.
      if (isMain || error instanceof BrowserUnavailableError) throw error;
      return null;
    }
  }

  private async frameRef(frame: Frame): Promise<string | null> {
    const element = await this.bounded(() => frame.frameElement());
    try {
      return await this.bounded(() => element.getAttribute(REF_ATTRIBUTE));
    } finally {
      await element.dispose().catch(() => undefined);
    }
  }

  /**
   * Resolves a ref and acts on it. Before acting, the element's safety facts
   * are read again and compared with the snapshot the guard decided on, so a
   * node the page reused for something else is never acted on.
   */
  private async act(ref: string, run: (locator: Locator) => Promise<unknown>, done: string): Promise<ActionResult> {
    const frame = REF_PATTERN.test(ref) ? this.frames.get(ref) : undefined;
    if (!frame) return { ok: false, detail: UNKNOWN };
    try {
      const current = await this.bounded(() => frame.evaluate<RawElement | null>(pageExpression({ describe: ref })));
      if (!current || safetyFingerprint(current) !== this.fingerprints.get(ref)) return { ok: false, detail: CHANGED };
      await this.bounded(() => run(frame.locator(`[${REF_ATTRIBUTE}="${ref}"]`)));
    } catch (error: unknown) {
      if (error instanceof BrowserUnavailableError) throw error;
      // Playwright's message can quote page text, so the model gets a fixed sentence instead.
      return { ok: false, detail: error instanceof Error && error.name === "TimeoutError" ? TIMED_OUT : FAILED };
    }
    await this.settle();
    return { ok: true, detail: done };
  }

  /** Waits for the page to go quiet. A page that stays busy is still read as it is. */
  private async settle(): Promise<void> {
    try {
      await this.page.waitForLoadState("domcontentloaded");
      await this.page.waitForLoadState("networkidle", { timeout: SETTLE_TIMEOUT_MS });
    } catch {
      // Still loading after the wait: the snapshot that follows shows whatever is there.
    }
  }
}

/** Opens the one browser of a run: one context, one page, nothing persistent, own origin only. */
export async function openPlaywrightSession(options: SessionOptions): Promise<BrowserSession> {
  const browser = await launch();
  try {
    const context = await newContext(browser, options);
    const page = await context.newPage();
    // The run has one page. Anything a site opens next to it is closed again.
    context.on("page", (other) => {
      if (other !== page) void other.close();
    });
    return new PlaywrightSession(browser, context, page, options);
  } catch (error: unknown) {
    await browser.close();
    throw new BrowserUnavailableError(firstLine(error, "Browser session could not be set up"));
  }
}
