import { beforeEach, describe, expect, it, vi } from "vitest";
import { XAI_CLI_RESPONSES_URL } from "../../extensions/xai/constants";
import { acquireXaiRedirectGuard } from "../../extensions/xai/responses/redirect-guard";
import { jsonResponse } from "../fixtures/http";

const URL_A = XAI_CLI_RESPONSES_URL;
const URL_B = "https://example.test/b";

/** Error whose stack is captured where the base fetch is reached. */
let baseStack = "";
let respond: () => Response;
const baseFetch = vi.fn<typeof fetch>();

/** Number of our wrappers a request passed through before the base fetch. */
function guardFrames(): number {
  return baseStack.split("\n").filter((line) => line.includes("responses/redirect-guard.ts")).length;
}

/** Install a foreign wrapper that delegates to the fetch it replaced. */
function wrapFetch() {
  const saved = globalThis.fetch;
  const wrapper = vi.fn<typeof fetch>((input, init) => saved(input, init));
  globalThis.fetch = wrapper;
  return { wrapper, restore: () => { globalThis.fetch = saved; } };
}

beforeEach(() => {
  respond = () => jsonResponse({ ok: true });
  const limit = Error.stackTraceLimit;
  baseFetch.mockReset().mockImplementation(async () => {
    Error.stackTraceLimit = 500;
    baseStack = String(new Error().stack);
    Error.stackTraceLimit = limit;
    return respond();
  });
  vi.stubGlobal("fetch", baseFetch);
});

const lastInit = () => baseFetch.mock.calls.at(-1)![1];

/** Assert that the URL is guarded and reached the base through `frames` wrappers. */
async function expectGuarded(url: string, frames: number) {
  await globalThis.fetch(url, { method: "POST" });
  expect(lastInit()).toEqual({ method: "POST", redirect: "error" });
  expect(guardFrames()).toBe(frames);
}

describe("xAI redirect guard", () => {
  it("guards only the active URL and restores fetch when nothing intervened", async () => {
    const release = acquireXaiRedirectGuard(URL_A);
    await expectGuarded(URL_A, 1);
    const init = { method: "GET" };
    await globalThis.fetch(URL_B, init);
    expect(lastInit()).toBe(init);
    release();
    release();
    expect(globalThis.fetch).toBe(baseFetch);
  });

  it("shares one wrapper across concurrent guards on the same and different URLs", async () => {
    const releases = [URL_A, URL_A, URL_B].map(acquireXaiRedirectGuard);
    const guard = globalThis.fetch;
    await expectGuarded(URL_A, 1);
    await expectGuarded(URL_B, 1);
    releases[0]();
    await expectGuarded(URL_A, 1);
    releases[1]();
    await globalThis.fetch(URL_A);
    expect(lastInit()).toBeUndefined();
    await expectGuarded(URL_B, 1);
    expect(globalThis.fetch).toBe(guard);
    releases[2]();
    expect(globalThis.fetch).toBe(baseFetch);
  });

  it("is a transparent pass-through when a foreign wrapper outlives the stream", async () => {
    const release = acquireXaiRedirectGuard(URL_A);
    const { wrapper } = wrapFetch();
    release();
    expect(globalThis.fetch).toBe(wrapper);

    const redirect = new Response("raw body", { status: 500 });
    respond = () => redirect;
    const init = { method: "POST" };
    expect(await globalThis.fetch(URL_A, init)).toBe(redirect);
    expect(lastInit()).toBe(init);
    expect(redirect.bodyUsed).toBe(false);
  });

  it("does not grow across streams when a foreign wrapper stays installed", async () => {
    const release = acquireXaiRedirectGuard(URL_A);
    const { wrapper } = wrapFetch();
    release();

    for (let stream = 0; stream < 50; stream++) {
      const releaseNext = acquireXaiRedirectGuard(URL_A);
      // The buried wrapper plus one outermost wrapper, on every stream.
      await expectGuarded(URL_A, 2);
      releaseNext();
      expect(globalThis.fetch).toBe(wrapper);
    }
    await globalThis.fetch(URL_A);
    expect(guardFrames()).toBe(1);
  });

  it("does not grow when a foreign wrapper is installed mid-stream and removed after each stream", async () => {
    for (let stream = 0; stream < 50; stream++) {
      const release = acquireXaiRedirectGuard(URL_A);
      const foreign = wrapFetch();
      await expectGuarded(URL_A, 1);
      release();
      // Puts our now idle wrapper back as the global fetch.
      foreign.restore();
    }
    await globalThis.fetch(URL_A);
    expect(guardFrames()).toBe(1);
    expect(lastInit()).toBeUndefined();

    acquireXaiRedirectGuard(URL_A)();
    expect(globalThis.fetch).toBe(baseFetch);
  });

  it("reactivates when a foreign wrapper restores our guard during a later stream", async () => {
    const release = acquireXaiRedirectGuard(URL_A);
    const foreign = wrapFetch();
    release();
    const releaseNext = acquireXaiRedirectGuard(URL_A);
    foreign.restore();
    await expectGuarded(URL_A, 1);
    releaseNext();
    expect(globalThis.fetch).toBe(baseFetch);
  });

  it("guards a later stream after foreign code replaces fetch without delegating", async () => {
    const release = acquireXaiRedirectGuard(URL_A);
    const replacement = vi.fn<typeof fetch>(async () => jsonResponse({ ok: true }));
    globalThis.fetch = replacement;
    release();
    expect(globalThis.fetch).toBe(replacement);

    const releaseNext = acquireXaiRedirectGuard(URL_A);
    await globalThis.fetch(URL_A, { method: "POST" });
    expect(replacement).toHaveBeenCalledWith(URL_A, { method: "POST", redirect: "error" });
    expect(baseFetch).not.toHaveBeenCalled();
    releaseNext();
    expect(globalThis.fetch).toBe(replacement);
  });

  it("guards a stream that starts after a replacement while another is active", async () => {
    const releaseFirst = acquireXaiRedirectGuard(URL_A);
    const replacement = vi.fn<typeof fetch>(async () => jsonResponse({ ok: true }));
    globalThis.fetch = replacement;
    const releaseSecond = acquireXaiRedirectGuard(URL_B);
    await globalThis.fetch(URL_B);
    expect(replacement).toHaveBeenCalledWith(URL_B, { redirect: "error" });
    releaseSecond();
    await globalThis.fetch(URL_A);
    expect(replacement).toHaveBeenLastCalledWith(URL_A, { redirect: "error" });
    releaseFirst();
    expect(globalThis.fetch).toBe(replacement);
  });

  it("scrubs an error body once when two wrappers are in the chain", async () => {
    const release = acquireXaiRedirectGuard(URL_A);
    const { wrapper } = wrapFetch();
    release();
    respond = () => jsonResponse({ message: "RAW_SECRET encrypted_content is incompatible" }, 400);

    const releaseNext = acquireXaiRedirectGuard(URL_A);
    const response = await globalThis.fetch(URL_A, { method: "POST" });
    // The outer wrapper hands back the inner wrapper's scrubbed response as is.
    expect(response).toBe(await wrapper.mock.results[0].value);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: { message: "encrypted_content" } });
    releaseNext();
  });
});
