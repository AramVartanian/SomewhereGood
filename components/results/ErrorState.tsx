import Link from "next/link";
import { RotateCcw } from "lucide-react";
import { DiveDeeper } from "./DiveDeeper";

interface ErrorStateProps {
  message: string;
  request: string;
  canRetry: boolean;
  onRetry: () => void;
}

export function ErrorState({ message, request, canRetry, onRetry }: ErrorStateProps) {
  return (
    <main className="mx-auto max-w-[620px] px-5 pt-16 text-center animate-fade-up">
      <h1 className="font-serif text-[clamp(30px,5vw,44px)] font-semibold text-red">That did not work</h1>
      <p className="mx-auto mt-3 max-w-[460px] text-muted" role="alert">
        {message}
      </p>
      <div className="mt-7 flex flex-wrap justify-center gap-3">
        {canRetry && (
          <button type="button" onClick={onRetry} className="inline-flex items-center gap-2 rounded-full bg-red px-6 py-3 font-semibold text-white hover:bg-red-dark">
            <RotateCcw size={16} strokeWidth={1.5} aria-hidden="true" /> Try again
          </button>
        )}
        <Link href="/" className="rounded-full border border-red px-6 py-3 font-semibold text-red hover:bg-red-soft">
          Back to start
        </Link>
      </div>
      <DiveDeeper plan={null} request={request} />
    </main>
  );
}
