"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, MessageCircle, Share2 } from "lucide-react";
import { track } from "@/lib/analytics";
import { requestShareLink, whatsappHref } from "@/lib/share/link";

const COPIED_MS = 2_000;

type Status = "idle" | "creating" | "open" | "expired" | "error";

interface ShareButtonProps {
  searchId: string;
  title: string;
}

/** Native share sheet where the browser has one; otherwise a small popover with Copy link and WhatsApp. */
export function ShareButton({ searchId, title }: ShareButtonProps) {
  const [link, setLink] = useState<{ searchId: string; url: string } | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [copied, setCopied] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (status !== "open" && status !== "expired" && status !== "error") return;
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !rootRef.current?.contains(event.target as Node)) setStatus("idle");
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [status]);

  const linkFor = async (): Promise<string | null> => {
    if (link?.searchId === searchId) return link.url;
    setStatus("creating");
    const result = await requestShareLink(searchId, window.location.origin, fetch);
    if (result.kind !== "ok") {
      setStatus(result.kind);
      return null;
    }
    setLink({ searchId, url: result.url });
    return result.url;
  };

  const share = async () => {
    const url = await linkFor();
    if (!url) return;
    if (typeof navigator.share === "function") {
      setStatus("idle");
      try {
        await navigator.share({ title, text: title, url });
        track("plan_share", { method: "native", searchId });
      } catch (error: unknown) {
        // Closing the sheet is fine. Safari refuses the sheet once the tap is too old (after making the link): fall back.
        if (!(error instanceof DOMException && error.name === "AbortError")) setStatus("open");
      }
      return;
    }
    setStatus("open");
  };

  const copy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), COPIED_MS);
      track("plan_share", { method: "copy", searchId });
    } catch {
      // The link stays visible in the field to copy by hand.
    }
  };

  const url = link?.searchId === searchId ? link.url : null;
  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => void share()}
        disabled={status === "creating"}
        aria-expanded={status === "open"}
        className="inline-flex items-center gap-1.5 rounded-control border border-line bg-paper px-3 py-1.5 text-sm font-medium text-ink hover:border-red hover:text-red disabled:opacity-60"
      >
        <Share2 size={14} strokeWidth={1.5} aria-hidden="true" /> {status === "creating" ? "Making a link" : "Share"}
      </button>
      {status === "open" && url && (
        <div role="dialog" aria-label="Share this plan" className="absolute left-0 sm:left-auto sm:right-0 top-full z-30 mt-2 w-[min(320px,calc(100vw-32px))] rounded-card border border-line bg-paper p-3 shadow-lg">
          <p className="text-sm font-medium text-ink">Send this plan to the people coming</p>
          <input readOnly value={url} aria-label="Share link" onFocus={(e) => e.currentTarget.select()} className="mt-2 w-full rounded-control border border-line bg-cream px-2 py-1.5 text-xs text-ink" />
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" onClick={() => void copy(url)} className="inline-flex items-center gap-1.5 rounded-control bg-red px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-red-dark">
              {copied ? <Check size={14} strokeWidth={1.5} aria-hidden="true" /> : <Copy size={14} strokeWidth={1.5} aria-hidden="true" />}
              <span aria-live="polite">{copied ? "Copied" : "Copy link"}</span>
            </button>
            <a
              href={whatsappHref(title, url)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => track("plan_share", { method: "whatsapp", searchId })}
              className="inline-flex items-center gap-1.5 rounded-control border border-line px-3.5 py-1.5 text-sm text-ink hover:border-red hover:text-red"
            >
              <MessageCircle size={14} strokeWidth={1.5} aria-hidden="true" /> WhatsApp
            </a>
          </div>
        </div>
      )}
      {(status === "expired" || status === "error") && (
        <p role="status" className="absolute left-0 sm:left-auto sm:right-0 top-full z-30 mt-2 w-[min(280px,calc(100vw-32px))] rounded-card border border-line bg-paper p-3 text-sm text-muted shadow-lg">
          {status === "expired"
            ? "This plan is more than an hour old, so it cannot be shared any more. Ask for a fresh one and share that."
            : "We could not make a link just now. Try again in a moment."}
        </p>
      )}
    </div>
  );
}
