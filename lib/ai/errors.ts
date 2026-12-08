/**
 * A model API answered with an error, or with a reply we could not read.
 * Used for providers reached without the Anthropic SDK (Nebius); the loops map it
 * like the SDK's own API errors. The message never carries the response body,
 * which can echo the request.
 */
export class ModelApiError extends Error {
  readonly status: number | null;

  constructor(message: string, status: number | null = null) {
    super(message);
    this.name = "ModelApiError";
    this.status = status;
  }
}

/** Rate limited by the model API (HTTP 429). */
export function isRateLimited(error: unknown): boolean {
  return error instanceof ModelApiError && error.status === 429;
}

/** A fetch that was cancelled through its AbortSignal. */
export function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}
