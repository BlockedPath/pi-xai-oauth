import { xaiHttpErrorFromResponse } from "../wire";

const guardedRedirectUrls = new Map<string, number>();
/** Every wrapper this module created, mapped to the fetch it wraps. */
const guardBases = new WeakMap<typeof fetch, typeof fetch>();
/** Responses already scrubbed by an inner guard. */
const scrubbedResponses = new WeakSet<Response>();

function fetchRequestUrl(input: string | URL | Request): string {
  return input instanceof Request ? input.url : String(input);
}

function createGuardFetch(baseFetch: typeof fetch): typeof fetch {
  const guardFetch: typeof fetch = async (input, init) => {
    const requestUrl = fetchRequestUrl(input);
    if (!guardedRedirectUrls.has(requestUrl)) return baseFetch(input, init);
    const response = await baseFetch(input, { ...init, redirect: "error" });
    if (response.ok || scrubbedResponses.has(response)) return response;
    const requestSignal =
      init?.signal ?? (input instanceof Request ? input.signal : undefined);
    const error = await xaiHttpErrorFromResponse(
      response,
      requestUrl,
      requestSignal,
    );
    const marker =
      error.code === "encrypted-content-mismatch"
        ? "encrypted_content"
        : error.code === "proxy-version-gate"
          ? "update_required"
          : "request failed";
    const scrubbed = new Response(JSON.stringify({ error: { message: marker } }), {
      status: response.status,
      statusText: response.statusText,
      headers: { "Content-Type": "application/json" },
    });
    scrubbedResponses.add(scrubbed);
    return scrubbed;
  };
  guardBases.set(guardFetch, baseFetch);
  return guardFetch;
}

/**
 * Reject redirects for one active xAI URL while leaving unrelated fetches unchanged.
 *
 * Concurrent callers share the outermost wrapper until the final URL guard is
 * released. Another extension may wrap `globalThis.fetch` meanwhile, which
 * leaves our wrapper in its chain as a pass-through. A wrapper that is outermost
 * again is reused. Any other outermost fetch gets a new wrapper, even if it may
 * still call an older one: whether it does is unknowable, and assuming so would
 * drop redirect protection when it does not. The final release removes that
 * wrapper, so sequential streams never accumulate them.
 */
export function acquireXaiRedirectGuard(url: string): () => void {
  if (!guardBases.has(globalThis.fetch)) {
    globalThis.fetch = createGuardFetch(globalThis.fetch);
  }
  guardedRedirectUrls.set(url, (guardedRedirectUrls.get(url) ?? 0) + 1);

  let released = false;
  return () => {
    if (released) return;
    released = true;
    const remaining = (guardedRedirectUrls.get(url) ?? 1) - 1;
    if (remaining > 0) guardedRedirectUrls.set(url, remaining);
    else guardedRedirectUrls.delete(url);
    if (guardedRedirectUrls.size > 0) return;
    const baseFetch = guardBases.get(globalThis.fetch);
    if (baseFetch) globalThis.fetch = baseFetch;
  };
}
