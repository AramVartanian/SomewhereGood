import Link from "next/link";
import { RotateCcw } from "lucide-react";

interface ErrorStateProps {
  title?: string;
  message: string;
  retryLabel?: string;
  /** Missing when trying again cannot help. */
  onRetry?: () => void;
  back?: { href: string; label: string };
}

const SECONDARY = "inline-flex min-h-12 items-center rounded-control border border-red px-6 font-semibold text-red transition-colors hover:bg-red-soft";

export function ErrorState({ title = "That did not work", message, retryLabel = "Try again", onRetry, back = { href: "/", label: "Back to start" } }: ErrorStateProps) {
  return (
    <main className="animate-fade-up mx-auto max-w-[620px] px-5 pt-16 text-center">
      <h1 className="t-title">{title}</h1>
      <p className="mx-auto mt-3 max-w-[460px] text-muted" role="alert">
        {message}
      </p>
      <div className="mt-7 flex flex-wrap justify-center gap-3">
        {onRetry && (
          <button type="button" onClick={onRetry} className="press inline-flex min-h-12 items-center gap-2 rounded-control bg-red px-6 font-semibold text-white transition-colors hover:bg-red-dark">
            <RotateCcw size={16} strokeWidth={1.5} aria-hidden="true" /> {retryLabel}
          </button>
        )}
        <Link href={back.href} className={SECONDARY}>
          {back.label}
        </Link>
      </div>
    </main>
  );
}
