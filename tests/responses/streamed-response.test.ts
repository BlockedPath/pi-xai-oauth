import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { XAI_CLI_RESPONSES_URL } from "../../extensions/xai/constants";
import {
  CURATED_FALLBACK_MODELS,
  KNOWN_XAI_MODEL_METADATA,
  setXaiRuntimeModels,
} from "../../extensions/xai/models";
import { createXaiResponse, postXaiJson } from "../../extensions/xai/responses";
import { requestBody } from "../fixtures/http";

const message = (text: string) => ({
  type: "message",
  content: [{ type: "output_text", text }],
});
const completed = (response: Record<string, unknown>) => ({
  type: "response.completed",
  response: { id: "resp", status: "completed", ...response },
});

/** Serialize events the way xAI documents them: an `event:` line, then `data:`. */
function frames(...events: any[]): string {
  return events.map((event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join("");
}

function sse(chunks: Array<string | Uint8Array>, onCancel: () => void = () => {}, close = true) {
  const encoder = new TextEncoder();
  return new Response(new ReadableStream({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(typeof chunk === "string" ? encoder.encode(chunk) : chunk);
      }
      if (close) controller.close();
    },
    cancel: onCancel,
  }), { status: 200, headers: { "content-type": "text/event-stream; charset=utf-8" } });
}

let sentBody: any;

function stub(respond: () => Response | Promise<Response>) {
  vi.stubGlobal("fetch", vi.fn(async (_url: unknown, init: RequestInit) => {
    sentBody = requestBody(init);
    return respond();
  }));
}

function call(signal?: AbortSignal, limits?: Parameters<typeof createXaiResponse>[4]) {
  return createXaiResponse(
    { kind: "oauth-session", token: "token" },
    { model: "grok-4.5", input: "hello" },
    signal,
    undefined,
    limits,
  );
}

beforeEach(() => setXaiRuntimeModels(KNOWN_XAI_MODEL_METADATA));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  setXaiRuntimeModels(CURATED_FALLBACK_MODELS);
});

describe("streamed Responses calls", () => {
  it("asks for a stream and returns the final event's response", async () => {
    let cancelled = false;
    const output = [message("done")];
    stub(() => sse([
      ": keep-alive\n\n",
      frames(
        { type: "response.created", response: { id: "resp", output: [] } },
        { type: "response.output_text.delta", delta: "do" },
        completed({ output, usage: { total_tokens: 3 } }),
      ),
    ], () => {
      cancelled = true;
    }, false));
    // The connection stays open, so returning proves the final event ends the read.
    await expect(call()).resolves.toEqual({
      id: "resp", status: "completed", output, usage: { total_tokens: 3 },
    });
    expect(sentBody.stream).toBe(true);
    expect(cancelled).toBe(true);
  });

  it("reassembles events split at any byte, with CRLF line endings", async () => {
    const output = [message("naïve 🚀")];
    const bytes = new TextEncoder().encode(frames(completed({ output })).replaceAll("\n", "\r\n"));
    stub(() => sse(Array.from(bytes, (byte) => new Uint8Array([byte]))));
    expect((await call()).output).toEqual(output);
  });

  it("rebuilds output from finished items when the final event omits it", async () => {
    stub(() => sse([frames(
      { type: "response.output_item.done", output_index: 1, item: message("second") },
      { type: "response.output_item.done", output_index: 0, item: message("first") },
      completed({}),
    )]));
    expect((await call()).output).toEqual([message("first"), message("second")]);
  });

  it("returns a truncated answer as the non-streaming API does", async () => {
    stub(() => sse([frames({
      type: "response.incomplete",
      response: { id: "resp", status: "incomplete", output: [message("partial")] },
    })]));
    expect(await call()).toMatchObject({ status: "incomplete" });
  });

  it("accepts a plain JSON answer", async () => {
    stub(() => new Response('{"id":"json"}', { headers: { "content-type": "application/json" } }));
    expect(await call()).toEqual({ id: "json" });
  });

  it.each([
    ["response.failed", { type: "response.failed", response: { error: { code: "server_error", message: "RAW_SECRET" } } }],
    ["error", { type: "error", code: "server_error", message: "RAW_SECRET" }],
  ])("reports a %s event without reflecting its text", async (_name, event) => {
    stub(() => sse([frames(event)]));
    await expect(call()).rejects.toThrow(/^xAI API error: Responses failed$/);
  });

  it.each([
    ["malformed", ["data: RAW_SECRET\n\n"]],
    ["cut off mid-event", ['data: {"type":"response.completed","response":{"id":"RAW_SECRET']],
    ["ended without a final event", [frames({ type: "response.output_text.delta", delta: "RAW_SECRET" })]],
    ["empty", []],
  ])("rejects a stream that is %s", async (_name, chunks) => {
    stub(() => sse(chunks));
    await expect(call()).rejects.toThrow(/^xAI returned an invalid response\.$/);
  });

  it("bounds one event and the finished output, but not the deltas", async () => {
    const limits = { maxResponseBytes: 1_000 };
    const delta = frames({ type: "response.output_text.delta", delta: "x".repeat(100) });
    stub(() => sse([delta.repeat(50), frames(completed({ output: [message("ok")] }))]));
    await expect(call(undefined, limits)).resolves.toMatchObject({ id: "resp" });

    const tooLarge = /^xAI response exceeded the size limit\.$/;
    stub(() => sse([`data: ${"x".repeat(600)}`, "x".repeat(600)], undefined, false));
    await expect(call(undefined, limits)).rejects.toThrow(tooLarge);
    stub(() => sse([`data: ${"x".repeat(400)}\n`.repeat(3)], undefined, false));
    await expect(call(undefined, limits)).rejects.toThrow(tooLarge);
    const item = { type: "response.output_item.done", output_index: 0, item: message("x".repeat(400)) };
    stub(() => sse([frames(item, item, item)], undefined, false));
    await expect(call(undefined, limits)).rejects.toThrow(tooLarge);
  });

  it("counts UTF-8 bytes, not characters", async () => {
    const event = { type: "response.output_text.delta", delta: "é".repeat(600) };
    stub(() => sse([frames(event)], undefined, false));
    await expect(call(undefined, { maxResponseBytes: 1_000 })).rejects.toThrow(/size limit/);
  });

  it.each([0, 1, 2])("accepts an event exactly at the limit when split %i characters before its line ends", async (before) => {
    const data = JSON.stringify(completed({ output: [message("ok")] }));
    const line = `data: ${data}\r\n`;
    const split = line.length - before;
    stub(() => sse([line.slice(0, split), `${line.slice(split)}\r\n`]));
    await expect(call(undefined, { maxResponseBytes: data.length })).resolves.toMatchObject({ id: "resp" });
    stub(() => sse([line.slice(0, split), `${line.slice(split)}\r\n`]));
    await expect(call(undefined, { maxResponseBytes: data.length - 1 })).rejects.toThrow(/size limit/);
  });

  it("bounds output rebuilt from finished items together with the final event", async () => {
    const item = { type: "response.output_item.done", output_index: 0, item: message("x".repeat(600)) };
    const chunks = [frames(item, completed({ metadata: "y".repeat(600) }))];
    stub(() => sse(chunks));
    await expect(call(undefined, { maxResponseBytes: 1_000 })).rejects.toThrow(/size limit/);
    stub(() => sse(chunks));
    await expect(call(undefined, { maxResponseBytes: 2_000 })).resolves.toMatchObject({ output: [item.item] });
  });

  it("stops when the caller aborts mid-stream, keeping the caller's reason", async () => {
    const controller = new AbortController();
    const reason = new Error("caller stopped");
    let cancelled = false;
    stub(() => {
      setTimeout(() => controller.abort(reason), 0);
      return sse([frames({ type: "response.created", response: {} })], () => {
        cancelled = true;
      }, false);
    });
    await expect(call(controller.signal)).rejects.toBe(reason);
    expect(cancelled).toBe(true);
  });

  it.each(["UND_ERR_HEADERS_TIMEOUT", "UND_ERR_BODY_TIMEOUT"])("explains %s from Pi's HTTP layer", async (code) => {
    const failure = Object.assign(new TypeError("fetch failed"), { cause: { code } });
    stub(() => Promise.reject(failure));
    await expect(call()).rejects.toThrow(/Pi's HTTP idle timeout/);
    await expect(postXaiJson("token", XAI_CLI_RESPONSES_URL, {})).rejects.toThrow(/Pi's HTTP idle timeout/);
  });

  it("leaves other network failures unchanged", async () => {
    const failure = new TypeError("fetch failed");
    stub(() => Promise.reject(failure));
    await expect(call()).rejects.toBe(failure);
  });
});
