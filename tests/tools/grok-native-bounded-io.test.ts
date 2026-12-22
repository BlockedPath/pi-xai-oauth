import { execFileSync } from "node:child_process";
import { appendFileSync, closeSync, constants, openSync, truncateSync, unlinkSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { XAI_GROK_NATIVE_TOOL_NAME_MAP } from "../../extensions/xai/constants";
import {
  CURATED_FALLBACK_MODELS,
  KNOWN_XAI_MODEL_METADATA,
  setXaiRuntimeModels,
} from "../../extensions/xai/models";
import { registerGrokNativeTools } from "../../extensions/xai/tools/grok-native";
import { writeContainedTextFile } from "../../extensions/xai/tools/grok-native-paths";
import { createExtensionHarness, toolExecutionContext } from "../fixtures/extension-api";
import { createTempDir } from "../fixtures/temp";

const MAX_FILE_BYTES = 5_000_000;
const MAX_TOTAL_BYTES = 100_000_000;

const io = vi.hoisted(() => ({
  opens: 0,
  readdirs: 0,
  bytesRead: 0,
  beforeWriteOpen: undefined as ((path: string) => void) | undefined,
  afterStat: undefined as ((path: string) => void) | undefined,
}));

vi.mock("node:fs/promises", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs/promises")>();
  return {
    ...actual,
    readdir: async (...args: any[]) => {
      io.readdirs += 1;
      return await (actual.readdir as any)(...args);
    },
    open: async (...args: any[]) => {
      io.opens += 1;
      const path = String(args[0]);
      if (typeof args[1] === "number" && (args[1] & constants.O_WRONLY) !== 0) io.beforeWriteOpen?.(path);
      const handle = await (actual.open as any)(...args);
      const stat = handle.stat.bind(handle);
      const read = handle.read.bind(handle);
      const readFile = handle.readFile.bind(handle);
      handle.stat = async (...statArgs: any[]) => {
        const info = await stat(...statArgs);
        io.afterStat?.(path);
        return info;
      };
      handle.read = async (...readArgs: any[]) => {
        const result = await read(...readArgs);
        io.bytesRead += result.bytesRead;
        return result;
      };
      // An unbounded handle.readFile must count too, so a revert fails the caps.
      handle.readFile = async (...readArgs: any[]) => {
        const content = await readFile(...readArgs);
        io.bytesRead += Buffer.byteLength(content);
        return content;
      };
      return handle;
    },
  };
});

let temp: Awaited<ReturnType<typeof createTempDir>>;
let h: ReturnType<typeof createExtensionHarness>;
let releaseFifo: (() => void) | undefined;

beforeEach(async () => {
  temp = await createTempDir("pi-xai-grok-bounded-io-");
  h = createExtensionHarness();
  setXaiRuntimeModels(KNOWN_XAI_MODEL_METADATA);
  registerGrokNativeTools(h.api);
  Object.assign(io, { opens: 0, readdirs: 0, bytesRead: 0 });
});

afterEach(async () => {
  io.beforeWriteOpen = undefined;
  io.afterStat = undefined;
  releaseFifo?.();
  releaseFifo = undefined;
  setXaiRuntimeModels(CURATED_FALLBACK_MODELS);
  await temp.cleanup();
});

async function run(name: string, params: any) {
  const dispatchName =
    Object.entries(XAI_GROK_NATIVE_TOOL_NAME_MAP).find(([, publicName]) => publicName === name)?.[0] ?? name;
  return h.tools.get(dispatchName).execute(
    "call",
    params,
    new AbortController().signal,
    () => {},
    toolExecutionContext(temp.path),
  );
}

describe.runIf(process.platform !== "win32")("Grok-native FIFO writes", () => {
  /** Create a FIFO whose blocked opens, if any, are released during cleanup. */
  function makeFifo(path: string) {
    execFileSync("mkfifo", [path]);
    releaseFifo = () => closeSync(openSync(path, constants.O_RDONLY | constants.O_NONBLOCK));
  }

  it("rejects a FIFO without a reader instead of blocking", async () => {
    const fifo = join(temp.path, "pipe");
    makeFifo(fifo);
    await expect(writeContainedTextFile(fifo, "text", "pipe")).rejects.toThrow(/^Not a file: pipe$/);
  }, 5_000);

  it("rejects a FIFO that has a reader", async () => {
    const fifo = join(temp.path, "pipe");
    makeFifo(fifo);
    const reader = openSync(fifo, constants.O_RDONLY | constants.O_NONBLOCK);
    try {
      await expect(writeContainedTextFile(fifo, "text", "pipe")).rejects.toThrow(/^Not a file: pipe$/);
    } finally {
      closeSync(reader);
    }
  }, 5_000);

  it("does not block search_replace when the target is swapped for a FIFO", async () => {
    await writeFile(join(temp.path, "target.txt"), "old");
    io.beforeWriteOpen = (path) => {
      io.beforeWriteOpen = undefined;
      unlinkSync(path);
      makeFifo(path);
    };
    await expect(run("search_replace", { file_path: "target.txt", old_string: "old", new_string: "new" }))
      .rejects.toThrow(/Not a file: target\.txt/);
  }, 5_000);
});

describe("Grok-native grep byte caps", () => {
  it("skips a file that grows over the per-file cap after stat", async () => {
    await writeFile(join(temp.path, "grows.txt"), "needle\n");
    io.afterStat = (path) => truncateSync(path, MAX_FILE_BYTES * 2);
    const result = await run("grep", { pattern: "needle", path: "." });
    expect(result.content[0].text).toBe("No matches found");
    expect(io.bytesRead).toBeLessThanOrEqual(MAX_FILE_BYTES + 1);
  });

  it("counts bytes added after stat toward the total cap", async () => {
    // Twenty files fit with 20 bytes to spare; whichever comes last grows past the rest.
    const names = Array.from({ length: 21 }, (_, index) => `file-${index}.txt`);
    for (const name of names) await writeFile(join(temp.path, name), "needle\n");
    io.afterStat = (path) => truncateSync(path, MAX_FILE_BYTES - 1);
    const result = await run("grep", { pattern: "needle", path: ".", output_mode: "count" });
    const lines = result.content[0].text.split("\n");
    expect(lines.filter((line: string) => /^file-\d+\.txt:1$/.test(line))).toHaveLength(20);
    expect(lines.at(-1)).toBe(`[${MAX_TOTAL_BYTES} byte scan limit reached]`);
    expect(result.details).toEqual({ outputLimitReached: false, byteLimitReached: false, scanLimitReached: true });
    expect(io.bytesRead).toBeLessThanOrEqual(MAX_TOTAL_BYTES + 1);
  }, 30_000);

  it("searches growth within the caps and keeps characters split across chunks intact", async () => {
    await writeFile(join(temp.path, "split.txt"), "x\n");
    io.afterStat = (path) => {
      if (basename(path) !== "split.txt") return;
      io.afterStat = undefined;
      // The first byte of the emoji is the last byte of the first 64 KiB chunk.
      appendFileSync(path, `${"x".repeat(64 * 1024 - 4)}\n🚀 needle\n`);
    };
    const result = await run("grep", { pattern: "^🚀 needle$", path: "." });
    expect(result.content[0].text).toBe("split.txt:3: 🚀 needle");
  });
});

describe("Grok-native grep head_limit 0", () => {
  beforeEach(async () => {
    await mkdir(join(temp.path, "src"));
    await writeFile(join(temp.path, "src/a.ts"), "needle\n");
  });

  it.each([undefined, "content", "files_with_matches", "count"])(
    "reports the limit without walking or reading files (output_mode %s)",
    async (outputMode) => {
      const result = await run("grep", { pattern: "needle", path: ".", head_limit: 0, output_mode: outputMode });
      expect(result).toEqual({
        content: [{ type: "text", text: "\n[0 output line limit reached]" }],
        details: { outputLimitReached: true, byteLimitReached: false, scanLimitReached: false },
      });
      expect(io).toMatchObject({ opens: 0, readdirs: 0, bytesRead: 0 });
    },
  );

  it.each([
    ["an invalid regex", { pattern: "[" }, /Invalid regex pattern/],
    ["an unsafe regex", { pattern: "(a+)+" }, /Unsafe regex pattern/],
    ["a path outside the workspace", { path: ".." }, /outside the workspace/],
    ["a missing path", { path: "missing" }, /Path not found/],
    ["an unsupported file type", { type: "nope" }, /Unsupported grep file type/],
    ["an unsupported output mode", { output_mode: "nope" }, /Unsupported grep output_mode/],
  ])("still rejects %s", async (_name, params, message) => {
    await expect(run("grep", { pattern: "needle", path: ".", head_limit: 0, ...params })).rejects.toThrow(message);
  });
});
