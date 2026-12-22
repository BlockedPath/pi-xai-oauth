import { spawnSync } from "node:child_process";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { delimiter, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  XAI_GROK_NATIVE_WEB_SEARCH_DISPATCH_NAME,
  XAI_GROK_NATIVE_WEB_SEARCH_NAME,
} from "../../extensions/xai/constants";
import { XAI_NETWORK_TOOL_NAMES } from "../../extensions/xai/tools/model-scope";
import { XAI_VOICE_COMMAND } from "../../extensions/xai/voice/dictation";
import { XAI_TALK_COMMAND } from "../../extensions/xai/voice/talk";
import { createTempDir } from "../fixtures/temp";

const cli = join(import.meta.dirname, "../../bin/setup.js");
const setup = createRequire(import.meta.url)(cli) as {
  checkPi(options?: { platform?: string; spawn?: unknown }): boolean;
  printNextSteps(nonInteractive?: boolean): void;
};

describe("pi detection", () => {
  it.each([
    ["win32", "where"],
    ["linux", "which"],
    ["darwin", "which"],
  ])("on %s asks %s without a shell and never spawns pi itself", (platform, locator) => {
    const spawn = vi.fn((..._args: any[]) => ({ status: 0 }));
    expect(setup.checkPi({ platform, spawn })).toBe(true);
    expect(spawn).toHaveBeenCalledOnce();
    const [command, args, options] = spawn.mock.calls[0];
    expect(command).toBe(locator);
    expect(args).toEqual(["pi"]);
    expect(options.shell).toBeFalsy();
  });

  it.each([
    ["pi is not found", { status: 1 }],
    ["the locator is unavailable", { status: null, error: new Error("ENOENT") }],
  ])("reports pi as missing when %s", (_label, result) => {
    expect(setup.checkPi({ platform: "win32", spawn: () => result })).toBe(false);
  });
});

describe("next steps", () => {
  it.each([false, true])("lists every opt-in tool and command (nonInteractive=%s)", (nonInteractive) => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    setup.printNextSteps(nonInteractive);
    const output = log.mock.calls.map((args) => args.join(" ")).join("\n");

    const listed = [...output.matchAll(/• (\S+)/g)].map((match) => match[1]).sort();
    const registered = XAI_NETWORK_TOOL_NAMES.map((name) =>
      name === XAI_GROK_NATIVE_WEB_SEARCH_DISPATCH_NAME ? XAI_GROK_NATIVE_WEB_SEARCH_NAME : name,
    ).sort();
    expect(listed).toEqual(registered);
    for (const command of ["xai-tools", "xai-usage", XAI_VOICE_COMMAND, XAI_TALK_COMMAND]) {
      expect(output).toContain(`/${command}`);
    }
  });
});

describe.skipIf(process.platform === "win32")("setup CLI with a stub pi", () => {
  let home: Awaited<ReturnType<typeof createTempDir>>;
  beforeEach(async () => {
    home = await createTempDir("pi-xai-install-");
  });
  afterEach(async () => home.cleanup());

  function runSetup(path: string) {
    return spawnSync(process.execPath, [cli, "--yes"], {
      cwd: home.path,
      env: { HOME: home.path, USERPROFILE: home.path, PATH: path },
      encoding: "utf8",
    });
  }

  it("finds pi, installs the package, and writes settings", async () => {
    const bin = join(home.path, "bin");
    await mkdir(bin);
    await writeFile(join(bin, "pi"), '#!/bin/sh\necho "$@" > "$HOME/pi-args"\n', { mode: 0o755 });

    const result = runSetup([bin, "/usr/bin", "/bin"].join(delimiter));
    expect(result.status, result.stderr).toBe(0);
    expect(await readFile(join(home.path, "pi-args"), "utf8")).toBe("install npm:pi-xai-oauth\n");
    const settings = await readFile(join(home.path, ".pi/agent/settings.json"), "utf8");
    expect(JSON.parse(settings)).toMatchObject({ packages: ["npm:pi-xai-oauth"], defaultProvider: "xai" });
  });

  it("stops before touching settings when pi is not on PATH", async () => {
    const result = runSetup(home.path);
    expect(result.status).toBe(1);
    expect(result.stdout).toContain("'pi' command not found in PATH");
    expect(await readdir(home.path)).toEqual([]);
  });
});
