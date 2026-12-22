import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { acquireXaiRedirectGuard } from "../../extensions/xai/responses/redirect-guard";

const GUARDED = "https://cli-chat-proxy.grok.com/v1/responses";
const originalFetch = globalThis.fetch;
let native: ReturnType<typeof vi.fn>;

beforeEach(() => {
  native = vi.fn(async () => new Response("{}", { status: 200 }));
  globalThis.fetch = native as unknown as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = originalFetch;
});

/** Wrap the current global fetch the way another extension would. */
function installForeignWrapper() {
  const base = globalThis.fetch;
  const wrapper = vi.fn((input: any, init?: any) => base(input, init));
  globalThis.fetch = wrapper as unknown as typeof fetch;
  return { wrapper, base };
}

const redirectMode = (mock: ReturnType<typeof vi.fn>) => mock.mock.calls.at(-1)?.[1]?.redirect;

describe("xAI redirect guard", () => {
  it("guards only the active URL and restores fetch after the last release", async () => {
    const releaseFirst = acquireXaiRedirectGuard(GUARDED);
    const guard = globalThis.fetch;
    const releaseSecond = acquireXaiRedirectGuard(GUARDED);
    expect(globalThis.fetch).toBe(guard);

    await fetch(GUARDED);
    expect(redirectMode(native)).toBe("error");
    await fetch("https://other.example.test");
    expect(redirectMode(native)).toBeUndefined();

    releaseFirst();
    releaseFirst();
    expect(globalThis.fetch).toBe(guard);
    releaseSecond();
    expect(globalThis.fetch).toBe(native);
  });

  it("does not grow the chain when another extension wraps fetch mid-stream", async () => {
    const release = acquireXaiRedirectGuard(GUARDED);
    const { wrapper } = installForeignWrapper();
    release();
    expect(globalThis.fetch).toBe(wrapper);

    for (let stream = 0; stream < 5; stream += 1) {
      const releaseNext = acquireXaiRedirectGuard(GUARDED);
      await fetch(GUARDED);
      expect(redirectMode(wrapper)).toBe("error");
      expect(redirectMode(native)).toBe("error");
      releaseNext();
      expect(globalThis.fetch).toBe(wrapper);
    }
    expect(wrapper).toHaveBeenCalledTimes(5);
    expect(native).toHaveBeenCalledTimes(5);
  });

  it("reuses and then removes a guard the other extension restored", () => {
    const release = acquireXaiRedirectGuard(GUARDED);
    const { base: strandedGuard } = installForeignWrapper();
    release();
    globalThis.fetch = strandedGuard;

    const releaseNext = acquireXaiRedirectGuard(GUARDED);
    expect(globalThis.fetch).toBe(strandedGuard);
    releaseNext();
    expect(globalThis.fetch).toBe(native);
  });

  it("still guards a new stream when fetch was replaced without delegating", async () => {
    const releaseFirst = acquireXaiRedirectGuard(GUARDED);
    const replacement = vi.fn(async () => new Response("{}", { status: 200 }));
    globalThis.fetch = replacement as unknown as typeof fetch;

    const releaseSecond = acquireXaiRedirectGuard(GUARDED);
    await fetch(GUARDED);
    expect(redirectMode(replacement)).toBe("error");
    releaseFirst();
    releaseSecond();
    expect(globalThis.fetch).toBe(replacement);
  });

  it("keeps scrubbed error classification through nested guards", async () => {
    native.mockImplementation(async () =>
      new Response("RAW_SECRET encrypted_content mismatch", { status: 400 }));
    const release = acquireXaiRedirectGuard(GUARDED);
    installForeignWrapper();
    const releaseNext = acquireXaiRedirectGuard(GUARDED);
    const response = await fetch(GUARDED);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: { message: "encrypted_content" } });
    release();
    releaseNext();
  });
});
