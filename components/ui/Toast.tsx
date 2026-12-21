"use client";

import { useCallback, useEffect, useState } from "react";
import { X } from "lucide-react";

export interface ToastMessage {
  text: string;
  action?: { label: string; onClick: () => void };
  /** How long it stays, in ms. */
  duration?: number;
}

const DEFAULT_MS = 6_000;

/** One message at a time; a new one replaces the old. */
export function useToast({ isAboveChat = false }: { isAboveChat?: boolean } = {}) {
  const [message, setMessage] = useState<ToastMessage | null>(null);
  const hide = useCallback(() => setMessage(null), []);
  const toast = <Toast message={message} isAboveChat={isAboveChat} onClose={hide} />;
  return { show: setMessage, hide, toast };
}

/** A short line at the bottom of the screen. The region is always there, so screen readers announce what appears in it. */
function Toast({ message, isAboveChat, onClose }: { message: ToastMessage | null; isAboveChat: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(onClose, message.duration ?? DEFAULT_MS);
    return () => clearTimeout(timer);
  }, [message, onClose]);

  return (
    <div role="status" aria-live="polite" className={`pointer-events-none fixed inset-x-0 z-50 flex justify-center px-4 ${isAboveChat ? "bottom-[calc(var(--chat-bar-h)+1rem)] xl:bottom-6" : "bottom-6"}`}>
      {message && (
        <div className="animate-reveal pointer-events-auto flex max-w-[520px] items-center gap-3 rounded-control bg-ink py-2 pl-4 pr-2 text-sm text-white shadow-popover">
          <span className="min-w-0 py-1">{message.text}</span>
          {message.action && (
            <button
              type="button"
              onClick={() => {
                message.action?.onClick();
                onClose();
              }}
              className="min-h-9 flex-none rounded-control px-3 font-semibold underline underline-offset-4 hover:bg-white/10"
            >
              {message.action.label}
            </button>
          )}
          <button type="button" onClick={onClose} aria-label="Close message" className="grid size-9 flex-none place-items-center rounded-full hover:bg-white/10">
            <X size={16} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
