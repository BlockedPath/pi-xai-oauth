import { afterEach, describe, expect, it, vi } from "vitest";
import { postXaiJson } from "../../extensions/xai/responses";

const URL_UNDER_TEST = "https://example.test";

function stubFetch(implementation: (init: RequestInit) => Response | Promise<Response>) {
  vi.stubGlobal("fetch", vi.fn(async (_url: unknown, init: RequestInit) => implementation(init)));
}

/** A 200 response whose body never produces a byte. */
function stalledResponse(onCancel: () => void = () => {}) {
  return new Response(new ReadableStream({ cancel: onCancel }), { status: 200 });
}

function post(signal?: AbortSignal, limits?: Parameters<typeof postXaiJson>[5]) {
  return postXaiJson("token", URL_UNDER_TEST, {}, signal, {}, limits);
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("postXaiJson bounds", () => {
  it("never reflects a malformed success body", async () => {
    stubFetch(() => new Response("RAW_BODY_SECRET is not json", { status: 200 }));
    await expect(post()).rejects.toThrow(/^xAI returned an invalid response\.$/);
  });

  it("caps the response size by default and stops reading", async () => {
    let cancelled = false;
    const chunk = new Uint8Array(1024 * 1024);
    stubFetch(() => new Response(new ReadableStream({
      pull: (controller) => controller.enqueue(chunk),
      cancel: () => {
        cancelled = true;
      },
    }), { status: 200 }));
    await expect(post()).rejects.toThrow(/^xAI response exceeded the size limit\.$/);
    expect(cancelled).toBe(true);
  });

  it("times out a stalled body by default", async () => {
    vi.useFakeTimers();
    let cancelled = false;
    stubFetch(() => stalledResponse(() => {
      cancelled = true;
    }));
    const outcome = post().catch((error) => error);
    // Research calls answer only once finished, so they need most of an hour.
    await vi.advanceTimersByTimeAsync(59 * 60 * 1000);
    expect(cancelled).toBe(false);
    await vi.advanceTimersByTimeAsync(60 * 1000);
    expect((await outcome).message).toBe("xAI request timed out.");
    expect(cancelled).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("stops a stalled body when the caller aborts, keeping the caller's reason", async () => {
    const controller = new AbortController();
    const reason = new Error("caller stopped");
    stubFetch(() => {
      setTimeout(() => controller.abort(reason), 0);
      return stalledResponse();
    });
    await expect(post(controller.signal)).rejects.toBe(reason);
  });

  it("uses the caller's fixed message for oversized and malformed bodies", async () => {
    stubFetch(() => new Response("RAW_BODY_SECRET", { status: 200 }));
    const limits = { invalidResponseMessage: "fixed message" };
    await expect(post(undefined, limits)).rejects.toThrow(/^fixed message$/);
    await expect(post(undefined, { ...limits, maxResponseBytes: 4 })).rejects.toThrow(/^fixed message$/);
  });
});
