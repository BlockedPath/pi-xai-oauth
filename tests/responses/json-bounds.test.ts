import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  XAI_JSON_MAX_RESPONSE_BYTES,
  XAI_JSON_REQUEST_TIMEOUT_MS,
  XAI_RESPONSES_URL,
} from "../../extensions/xai/constants";
import {
  CURATED_FALLBACK_MODELS,
  KNOWN_XAI_MODEL_METADATA,
  setXaiRuntimeModels,
  XaiModelInputProvenance,
  type XaiCatalogModel,
} from "../../extensions/xai/models";
import { postXaiJson, streamSimpleXaiResponses } from "../../extensions/xai/responses";
import {
  createXaiVisionRoutingController,
  XAI_VISION_DESCRIPTION_ERROR,
} from "../../extensions/xai/vision-routing";
import { jsonResponse } from "../fixtures/http";
import { TEST_MODEL } from "../fixtures/models";

/** A 2xx or error response whose body never produces data or closes. */
function stalledResponse(status = 200) {
  const cancel = vi.fn();
  return { response: new Response(new ReadableStream<Uint8Array>({ cancel }), { status }), cancel };
}

function stubResponse(response: Response) {
  const fetchMock = vi.fn(async (_url: any, _init?: RequestInit) => response);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const post = (signal?: AbortSignal, bounds?: Parameters<typeof postXaiJson>[5]) =>
  postXaiJson("token", XAI_RESPONSES_URL, {}, signal, {}, bounds);

describe("postXaiJson bounds", () => {
  it("cancels a streamed body past the default cap with a generic error", async () => {
    const chunk = new Uint8Array(1024 * 1024).fill(0x20);
    let pulls = 0;
    const cancel = vi.fn();
    stubResponse(new Response(new ReadableStream<Uint8Array>({
      pull(controller) {
        pulls++;
        controller.enqueue(chunk);
      },
      cancel,
    })));

    await expect(post()).rejects.toThrow(/^xAI response exceeded the byte limit$/);
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(pulls).toBeLessThanOrEqual(XAI_JSON_MAX_RESPONSE_BYTES / chunk.byteLength + 2);
  });

  it("rejects a declared length past the default cap without reading", async () => {
    stubResponse(jsonResponse({}, 200, {
      "Content-Length": String(XAI_JSON_MAX_RESPONSE_BYTES + 1),
    }));
    await expect(post()).rejects.toThrow("xAI response exceeded the byte limit");
  });

  it.each([200, 500])("times out a stalled HTTP %i body at the default deadline", async (status) => {
    vi.useFakeTimers();
    const { response, cancel } = stalledResponse(status);
    const fetchMock = stubResponse(response);
    const settled = vi.fn();
    const pending = post().catch((error) => {
      settled();
      return error;
    });

    await vi.advanceTimersByTimeAsync(XAI_JSON_REQUEST_TIMEOUT_MS - 1);
    expect(settled).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);

    const error = await pending;
    expect(error.message).toBe("xAI request timed out");
    expect(error.name).not.toBe("AbortError");
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][1]?.signal?.aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each([200, 500])("reports caller cancellation of a stalled HTTP %i body as an AbortError", async (status) => {
    vi.useFakeTimers();
    const { response, cancel } = stalledResponse(status);
    const fetchMock = stubResponse(response);
    const controller = new AbortController();
    const pending = post(controller.signal).catch((error) => error);
    await vi.advanceTimersByTimeAsync(1);
    controller.abort();
    expect(fetchMock.mock.calls[0][1]?.signal?.aborted).toBe(true);

    expect(await pending).toMatchObject({
      name: "AbortError",
      message: "The operation was cancelled.",
    });
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("times out a request that never returns headers", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", vi.fn((_url: any, init: RequestInit) =>
      new Promise((_resolve, reject) => {
        init.signal?.addEventListener("abort", () => reject(init.signal?.reason));
      })));
    const settled = expect(post(undefined, { timeoutMs: 50 })).rejects.toThrow("xAI request timed out");
    await vi.advanceTimersByTimeAsync(50);
    await settled;
  });

  it("sends nothing when the caller already cancelled", async () => {
    const fetchMock = stubResponse(jsonResponse({}));
    await expect(post(AbortSignal.abort())).rejects.toMatchObject({ name: "AbortError" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("clears the deadline and caller listener after success and transport failure", async () => {
    vi.useFakeTimers();
    const controller = new AbortController();
    const remove = vi.spyOn(controller.signal, "removeEventListener");
    stubResponse(jsonResponse({ id: "ok" }));
    await expect(post(controller.signal)).resolves.toEqual({ id: "ok" });
    expect(vi.getTimerCount()).toBe(0);
    expect(remove).toHaveBeenCalledTimes(1);

    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("fetch failed"); }));
    await expect(post(controller.signal)).rejects.toThrow("fetch failed");
    expect(vi.getTimerCount()).toBe(0);
    expect(remove).toHaveBeenCalledTimes(2);
  });

  it.each(["UPSTREAM_SECRET not json", '{"a": UPSTREAM_SECRET}', ""])(
    "reports malformed 2xx JSON %j without reflecting it",
    async (body) => {
      stubResponse(new Response(body, { status: 200 }));
      const error = await post().catch((value) => value);
      expect(error.message).toBe("xAI returned an invalid JSON response");
      expect(String(error.stack)).not.toContain("UPSTREAM_SECRET");
      expect(error.cause).toBeUndefined();
    },
  );

  it("lets callers replace the oversized and malformed errors", async () => {
    const bounds = { maxResponseBytes: 8, invalidResponseError: () => new Error("caller error") };
    stubResponse(new Response(JSON.stringify("x".repeat(8))));
    await expect(post(undefined, bounds)).rejects.toThrow("caller error");
    stubResponse(new Response("{oops"));
    await expect(post(undefined, bounds)).rejects.toThrow("caller error");
  });
});

describe("vision description error contract", () => {
  const entitlement = (id: string, input: ("text" | "image")[]): XaiCatalogModel => ({
    ...KNOWN_XAI_MODEL_METADATA[0],
    id,
    name: id,
    input,
    inputProvenance: XaiModelInputProvenance.AuthenticatedInputModalities,
  });
  const source = entitlement("text-source", ["text"]);
  const target = entitlement("vision-target", ["text", "image"]);
  const sourceModel = { ...TEST_MODEL, id: source.id, input: ["text"] } as any;

  beforeEach(() => setXaiRuntimeModels([source, target]));
  afterEach(() => setXaiRuntimeModels(CURATED_FALLBACK_MODELS));

  it.each([
    ["oversized", () => jsonResponse({ output_text: "x".repeat(256 * 1024) })],
    ["malformed", () => new Response("UPSTREAM_SECRET")],
  ])("keeps the fixed error for %s descriptions and never sends the source request", async (_label, respond) => {
    const controller = createXaiVisionRoutingController();
    controller.replaceCatalog([source, target]);
    controller.enable(sourceModel);
    const fetchMock = stubResponse(respond());

    const result = await streamSimpleXaiResponses(
      sourceModel,
      { messages: [{ role: "user", content: "describe", timestamp: 1 }] } as any,
      {
        apiKey: "oauth-token",
        onPayload(payload: any) {
          payload.input = [{
            role: "user",
            content: [{ type: "input_image", image_url: "https://example.test/x.png" }],
          }];
        },
      } as any,
      controller,
    ).result();

    expect(result.errorMessage).toBe(XAI_VISION_DESCRIPTION_ERROR);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
