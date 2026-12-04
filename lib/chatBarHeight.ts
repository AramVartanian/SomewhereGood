const CHAT_BAR_VAR = "--chat-bar-h";

interface Measured {
  getBoundingClientRect: () => { height: number };
}

interface StyledRoot {
  style: { setProperty: (name: string, value: string) => void; removeProperty: (name: string) => void };
}

type ObserverClass = new (callback: () => void) => { observe: (el: never) => void; disconnect: () => void };

/**
 * Keeps --chat-bar-h on the root in step with the phone chat bar's height, so
 * other bars can sit clear of it. Returns the cleanup, which always removes the
 * value, also where ResizeObserver is missing.
 */
export function trackChatBarHeight(el: Measured, root: StyledRoot, Observer: ObserverClass | undefined): () => void {
  const sync = () => root.style.setProperty(CHAT_BAR_VAR, `${Math.ceil(el.getBoundingClientRect().height)}px`);
  sync();
  const observer = Observer ? new Observer(sync) : null;
  observer?.observe(el as never);
  return () => {
    observer?.disconnect();
    root.style.removeProperty(CHAT_BAR_VAR);
  };
}
