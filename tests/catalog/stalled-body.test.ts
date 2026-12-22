import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  fetchXaiModelCatalog,
  normalizeXaiCatalogPayload,
  selectXaiModelCatalog,
  XaiCatalogCancelledError,
} from "../../extensions/xai/catalog";
import {
  XAI_MODEL_CATALOG_CACHE_SCHEMA,
  XAI_MODEL_CATALOG_FRESH_TTL_MS,
  XAI_MODEL_CATALOG_TIMEOUT_MS,
} from "../../extensions/xai/constants";
import { createTempDir } from "../fixtures/temp";

const credential = { access: "token" };

/** A fetch whose headers arrive but whose body never produces data or closes. */
function stalledFetch() {
  const cancel = vi.fn();
  let markStarted!: () => void;
  const started = new Promise<void>((resolve) => { markStarted = resolve; });
  const fetchImpl = async () => {
    markStarted();
    return new Response(new ReadableStream<Uint8Array>({ cancel }));
  };
  return { fetchImpl, cancel, started };
}

describe("stalled catalog bodies", () => {
  it("returns a transient outcome at the default deadline", async () => {
    vi.useFakeTimers();
    const { fetchImpl, cancel } = stalledFetch();
    const pending = fetchXaiModelCatalog(credential, { fetchImpl });
    await vi.advanceTimersByTimeAsync(XAI_MODEL_CATALOG_TIMEOUT_MS);
    await expect(pending).resolves.toEqual({ kind: "transient" });
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("returns a cancelled outcome when the caller aborts", async () => {
    const { fetchImpl, cancel, started } = stalledFetch();
    const controller = new AbortController();
    const pending = fetchXaiModelCatalog(credential, { fetchImpl, signal: controller.signal });
    await started;
    controller.abort();
    await expect(pending).resolves.toEqual({ kind: "cancelled" });
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it("selects the stale cache on timeout and throws on cancellation", async () => {
    const temp = await createTempDir("pi-xai-stalled-catalog-");
    try {
      const now = 2_000_000_000_000;
      const cachePath = join(temp.path, "cache", "models-v2.json");
      const models = normalizeXaiCatalogPayload({
        data: [{ model: "oauth-new", api_backend: "responses", context_window: 100_000 }],
      });
      await mkdir(join(cachePath, ".."), { recursive: true });
      await writeFile(cachePath, JSON.stringify({
        schemaVersion: XAI_MODEL_CATALOG_CACHE_SCHEMA,
        fetchedAt: now - XAI_MODEL_CATALOG_FRESH_TTL_MS,
        models,
      }));

      const selection = await selectXaiModelCatalog({
        credential, cachePath, now, timeoutMs: 20, fetchImpl: stalledFetch().fetchImpl,
      });
      expect(selection.source).toBe("stale-cache");
      expect(selection.models.map(({ id }) => id)).toEqual(["oauth-new"]);

      const { fetchImpl, started } = stalledFetch();
      const controller = new AbortController();
      const pending = selectXaiModelCatalog({
        credential, cachePath, now, signal: controller.signal, fetchImpl,
      });
      const settled = expect(pending).rejects.toBeInstanceOf(XaiCatalogCancelledError);
      await started;
      controller.abort();
      await settled;
    } finally {
      await temp.cleanup();
    }
  });
});
