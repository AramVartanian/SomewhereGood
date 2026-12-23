"use client";

import { useState } from "react";
import { Check, Copy, Ellipsis, Loader2, Mail, MessageCircle, Share2 } from "lucide-react";
import { track } from "@/lib/analytics";
import { emailHref, requestShareLink, whatsappHref } from "@/lib/share/link";
import { useMediaQuery } from "@/lib/useMediaQuery";
import { ACTION, ACTION_IDLE } from "@/components/results/actionStyle";
import { usePopover } from "@/components/ui/usePopover";

const COPIED_MS = 2_000;
const ROW = "flex min-h-11 w-full items-center gap-3 rounded-control px-2.5 text-sm font-medium text-ink transition-colors hover:bg-red-soft hover:text-red";

interface ShareButtonProps {
  planId: string;
  searchId: string;
  title: string;
  disabled: boolean;
}

/** Makes a read-only link and offers it in the site's own panel; the phone's share sheet stays one tap away. */
export function ShareButton({ planId, searchId, title, disabled }: ShareButtonProps) {
  const { isOpen, open, close, rootRef, buttonRef } = usePopover();
  const [link, setLink] = useState<{ searchId: string; url: string } | null>(null);
  const [isMaking, setIsMaking] = useState(false);
  const url = link?.searchId === searchId ? link.url : null;

  const toggle = async () => {
    if (isOpen) return close();
    open();
    if (url || isMaking) return;
    setIsMaking(true);
    const result = await requestShareLink(searchId, window.location.origin, fetch, planId);
    setIsMaking(false);
    if (result.kind === "ok") setLink({ searchId, url: result.url });
  };

  return (
    <div ref={rootRef} className="relative">
      <button ref={buttonRef} type="button" onClick={() => void toggle()} disabled={disabled} aria-haspopup="dialog" aria-expanded={isOpen} title="Share" className={`${ACTION} ${ACTION_IDLE}`}>
        <Share2 size={17} strokeWidth={1.5} aria-hidden="true" /> <span className="sr-only">Share</span>
      </button>
      {isOpen && (
        <div role="dialog" aria-label="Share this plan" className="animate-popover absolute right-0 top-full z-30 mt-2 w-[min(320px,calc(100vw-32px))] origin-top-right rounded-card border border-line bg-paper p-2 shadow-popover">
          <p className="px-2.5 pt-1.5 text-sm font-semibold text-ink">Send this plan</p>
          <p className="px-2.5 pb-2 text-xs text-muted">Anyone with the link can look at it for 30 days. They cannot change it.</p>
          {isMaking && (
            <p role="status" className="flex min-h-11 items-center gap-2 px-2.5 text-sm text-muted">
              <Loader2 size={15} strokeWidth={1.5} className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> Making a link
            </p>
          )}
          {!isMaking && !url && (
            <p role="alert" className="px-2.5 pb-2 text-sm text-red">
              The link could not be made just now. Close this and try again in a moment.
            </p>
          )}
          {!isMaking && url && <ShareRows url={url} title={title} searchId={searchId} />}
        </div>
      )}
    </div>
  );
}

function ShareRows({ url, title, searchId }: { url: string; title: string; searchId: string }) {
  const [copied, setCopied] = useState(false);
  const isTouch = useMediaQuery("(pointer: coarse)");
  const hasSheet = isTouch && typeof navigator.share === "function";

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), COPIED_MS);
      track("plan_share", { method: "copy", searchId });
    } catch {
      // The link stays visible in the field to copy by hand.
    }
  };
  const more = async () => {
    try {
      await navigator.share({ title, text: title, url });
      track("plan_share", { method: "native", searchId });
    } catch {
      // Closed without sending; the panel is still open with the other ways.
    }
  };

  const CopyIcon = copied ? Check : Copy;
  return (
    <>
      <div className="mb-1 flex items-center gap-1 rounded-control border border-line bg-cream p-1">
        <input readOnly value={url} aria-label="Share link" onFocus={(e) => e.currentTarget.select()} className="min-w-0 flex-1 bg-transparent px-2 text-xs text-muted outline-none" />
        <button
          type="button"
          onClick={() => void copy()}
          className="press inline-flex min-h-9 flex-none items-center gap-1.5 rounded-control bg-red px-3 text-sm font-semibold text-white transition-colors hover:bg-red-dark"
        >
          <CopyIcon key={String(copied)} size={14} strokeWidth={1.75} className={copied ? "animate-heart" : undefined} aria-hidden="true" />
          <span aria-live="polite">{copied ? "Copied" : "Copy link"}</span>
        </button>
      </div>
      <a href={whatsappHref(title, url)} target="_blank" rel="noopener noreferrer" onClick={() => track("plan_share", { method: "whatsapp", searchId })} className={ROW}>
        <MessageCircle size={17} strokeWidth={1.5} className="text-red" aria-hidden="true" /> WhatsApp
      </a>
      <a href={emailHref(title, url)} onClick={() => track("plan_share", { method: "email", searchId })} className={ROW}>
        <Mail size={17} strokeWidth={1.5} className="text-red" aria-hidden="true" /> Email
      </a>
      {hasSheet && (
        <button type="button" onClick={() => void more()} className={ROW}>
          <Ellipsis size={17} strokeWidth={1.5} className="text-red" aria-hidden="true" /> More
        </button>
      )}
    </>
  );
}
