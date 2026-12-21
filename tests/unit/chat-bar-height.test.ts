import { describe, expect, it, vi } from "vitest";
import { trackChatBarHeight } from "@/lib/chatBarHeight";

function fakes(height: number) {
  const props = new Map<string, string>();
  const root = { style: { setProperty: (k: string, v: string) => void props.set(k, v), removeProperty: (k: string) => void props.delete(k) } };
  const el = { getBoundingClientRect: () => ({ height }) };
  return { props, root, el };
}

describe("trackChatBarHeight", () => {
  it("sets the height, follows changes and clears it on cleanup", () => {
    const { props, root, el } = fakes(63.2);
    const disconnect = vi.fn();
    let onResize: () => void = () => undefined;
    class Observer {
      constructor(cb: () => void) {
        onResize = cb;
      }
      observe = vi.fn();
      disconnect = disconnect;
    }

    const stop = trackChatBarHeight(el, root, Observer);
    expect(props.get("--chat-bar-h")).toBe("64px");
    onResize();
    stop();

    expect(disconnect).toHaveBeenCalled();
    expect(props.has("--chat-bar-h")).toBe(false);
  });

  it("clears the height on cleanup also without ResizeObserver", () => {
    const { props, root, el } = fakes(40);

    const stop = trackChatBarHeight(el, root, undefined);
    expect(props.get("--chat-bar-h")).toBe("40px");
    stop();

    expect(props.has("--chat-bar-h")).toBe(false);
  });
});
