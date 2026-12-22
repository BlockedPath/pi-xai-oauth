import { xaiHttpErrorFromResponse } from "../wire";

const guardedRedirectUrls = new Map<string, number>();
/** Every guard this module installed, mapped to the fetch it wraps. */
const guardBaseFetch = new WeakMap<typeof fetch, typeof fetch>();

function fetchRequestUrl(input: string | URL | Request): string {
  return input instanceof Request ? input.url : String(input);
}

function createRedirectGuard(baseFetch: typeof fetch): typeof fetch {
  const guard: typeof fetch = async (input, init) => {
    const requestUrl = fetchRequestUrl(input);
    const guarded = guardedRedirectUrls.has(requestUrl);
    const response = await baseFetch(
      input,
      guarded ? { ...init, redirect: "error" } : init,
    );
    if (!guarded || response.ok) return response;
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
    return new Response(JSON.stringify({ error: { message: marker } }), {
      status: response.status,
      statusText: response.statusText,
      headers: { "Content-Type": "application/json" },
    });
  };
  guardBaseFetch.set(guard, baseFetch);
  return guard;
}

/**
 * Reject redirects for one active xAI URL while leaving unrelated fetches unchanged.
 *
 * A guard must be the outermost `globalThis.fetch` whenever an xAI stream
 * starts. If another extension wrapped or replaced fetch since, there is no way
 * to tell whether it still delegates to an earlier guard, so a new one goes on
 * top; a guard that is already outermost is reused instead of being wrapped
 * again. The last release removes every guard left on the outside, which keeps
 * the chain from growing with the number of streams.
 */
export function acquireXaiRedirectGuard(url: string): () => void {
  if (!guardBaseFetch.has(globalThis.fetch)) {
    globalThis.fetch = createRedirectGuard(globalThis.fetch);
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
    let baseFetch = guardBaseFetch.get(globalThis.fetch);
    while (baseFetch) {
      globalThis.fetch = baseFetch;
      baseFetch = guardBaseFetch.get(baseFetch);
    }
  };
}
