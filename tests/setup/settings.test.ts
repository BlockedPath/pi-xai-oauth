import { createRequire } from "node:module";
import nodeFs from "node:fs";
import { chmod, lstat, mkdir, readdir, readFile, stat, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { XAI_NETWORK_TOOL_NAMES } from "../../extensions/xai/tools/model-scope";
import { createTempDir } from "../fixtures/temp";
const require = createRequire(import.meta.url);
const setup = require("../../bin/setup.js") as {
  getNpmPackageName(source: string): string | undefined;
  pruneDuplicatePackageEntries(entries: any[], settingsPath: string, packageName?: string): any;
  updateSettings(path: string): boolean;
  checkPi(platform: string, run: (command: string, args: string[]) => { status: number | null }): boolean;
  printNextSteps(nonInteractive?: boolean): void;
};
let temp: Awaited<ReturnType<typeof createTempDir>>;
let settingsPath: string;
let localXai: string;
let localOther: string;
beforeEach(async () => {
  temp = await createTempDir("pi-xai-setup-");
  settingsPath = join(temp.path, ".pi/agent/settings.json");
  const xai = join(temp.path, "projects/pi-xai-oauth");
  const other = join(temp.path, "projects/other");
  await mkdir(xai, { recursive: true });
  await mkdir(other, { recursive: true });
  await writeFile(
    join(xai, "package.json"),
    JSON.stringify({ name: "pi-xai-oauth" }),
  );
  await writeFile(
    join(other, "package.json"),
    JSON.stringify({ name: "other-pkg" }),
  );
  localXai = "../../projects/pi-xai-oauth";
  localOther = "../../projects/other";
});
afterEach(async () => temp.cleanup());
describe("setup settings", () => {
  it.each([
    ["npm:pi-xai-oauth", "pi-xai-oauth"],
    ["npm:pi-xai-oauth@1.3.0", "pi-xai-oauth"],
    ["npm:@scope/pkg@1.2.3", "@scope/pkg"],
    ["git:github.com/user/repo", undefined],
  ])("parses %s", (source, expected) =>
    expect(setup.getNpmPackageName(source)).toBe(expected),
  );
  it("prunes local duplicates while retaining npm and unrelated entries", () => {
    expect(
      setup.pruneDuplicatePackageEntries(
        [localXai, "npm:pi-xai-oauth", localOther],
        settingsPath,
      ),
    ).toEqual({
      packages: ["npm:pi-xai-oauth", localOther],
      removed: [localXai],
      addedNpmPackage: false,
    });
  });
  it("prunes object local entries and adds npm when absent", () => {
    expect(
      setup.pruneDuplicatePackageEntries(
        [{ source: localXai, extensions: ["./extensions"] }],
        settingsPath,
      ),
    ).toEqual({
      packages: ["npm:pi-xai-oauth"],
      removed: [localXai],
      addedNpmPackage: true,
    });
  });
  it("treats npmjs and GitHub Packages distributions as one package", () => {
    expect(
      setup.pruneDuplicatePackageEntries(
        ["npm:pi-xai-oauth", "npm:@blockedpath/pi-xai-oauth", localXai, "npm:other"],
        settingsPath,
        "@blockedpath/pi-xai-oauth",
      ),
    ).toEqual({
      packages: ["npm:@blockedpath/pi-xai-oauth", "npm:other"],
      removed: ["npm:pi-xai-oauth", localXai],
      addedNpmPackage: false,
    });

    expect(
      setup.pruneDuplicatePackageEntries(
        ["npm:@blockedpath/pi-xai-oauth", "npm:other"],
        settingsPath,
      ),
    ).toEqual({
      packages: ["npm:@blockedpath/pi-xai-oauth", "npm:other"],
      removed: [],
      addedNpmPackage: false,
    });
  });
  it("writes pruned packages and preserves package-owned xai-auth defaults", async () => {
    await mkdir(join(settingsPath, ".."), { recursive: true });
    await writeFile(
      settingsPath,
      JSON.stringify({
        packages: [localXai, "npm:pi-xai-oauth"],
        defaultProvider: "xai-auth",
        defaultModel: "grok-4.6",
        defaultThinkingLevel: "high",
        unrelated: true,
      }),
    );
    expect(setup.updateSettings(settingsPath)).toBe(true);
    const value = JSON.parse(await readFile(settingsPath, "utf8"));
    expect(value).toMatchObject({
      packages: ["npm:pi-xai-oauth"],
      defaultProvider: "xai-auth",
      defaultModel: "grok-4.6",
      defaultThinkingLevel: "high",
      unrelated: true,
    });
  });
  it("defaults missing provider to native xai without overwriting other providers", async () => {
    await mkdir(join(settingsPath, ".."), { recursive: true });
    await writeFile(
      settingsPath,
      JSON.stringify({
        packages: ["npm:other"],
        defaultModel: "some-other-model",
        defaultThinkingLevel: "low",
      }),
    );
    setup.updateSettings(settingsPath);
    expect(JSON.parse(await readFile(settingsPath, "utf8"))).toMatchObject({
      packages: ["npm:other", "npm:pi-xai-oauth"],
      defaultProvider: "xai",
      defaultModel: "grok-4.6",
      defaultThinkingLevel: "high",
    });

    // An unrelated provider owns its own model selection. Seeding a Grok model
    // next to it would leave the user on an impossible provider/model pair.
    await writeFile(
      settingsPath,
      JSON.stringify({
        packages: ["npm:pi-xai-oauth"],
        defaultProvider: "anthropic",
        defaultModel: "claude-opus-4-6",
        defaultThinkingLevel: "medium",
      }),
    );
    setup.updateSettings(settingsPath);
    expect(JSON.parse(await readFile(settingsPath, "utf8"))).toMatchObject({
      packages: ["npm:pi-xai-oauth"],
      defaultProvider: "anthropic",
      defaultModel: "claude-opus-4-6",
      defaultThinkingLevel: "medium",
    });

    // Pi reads settings saved with a UTF-8 BOM, so setup must not treat them as corrupt.
    await writeFile(
      settingsPath,
      `\uFEFF${JSON.stringify({ defaultProvider: "anthropic", defaultModel: "claude-opus-4-6", theme: "dark" })}`,
    );
    setup.updateSettings(settingsPath);
    expect(JSON.parse(await readFile(settingsPath, "utf8"))).toEqual({
      packages: ["npm:pi-xai-oauth"],
      defaultProvider: "anthropic",
      defaultModel: "claude-opus-4-6",
      theme: "dark",
    });
  });
  it("fills blank xAI defaults but keeps a deliberate xAI model choice", async () => {
    await mkdir(join(settingsPath, ".."), { recursive: true });
    await writeFile(
      settingsPath,
      JSON.stringify({
        packages: ["npm:pi-xai-oauth"],
        defaultProvider: "xai",
        defaultModel: "grok-4-fast",
        defaultThinkingLevel: "low",
      }),
    );
    setup.updateSettings(settingsPath);
    expect(JSON.parse(await readFile(settingsPath, "utf8"))).toMatchObject({
      defaultProvider: "xai",
      defaultModel: "grok-4-fast",
      defaultThinkingLevel: "low",
    });

    await writeFile(
      settingsPath,
      JSON.stringify({
        packages: ["npm:pi-xai-oauth"],
        defaultProvider: "xai-auth",
        defaultModel: "",
      }),
    );
    setup.updateSettings(settingsPath);
    expect(JSON.parse(await readFile(settingsPath, "utf8"))).toMatchObject({
      defaultProvider: "xai-auth",
      defaultModel: "grok-4.6",
      defaultThinkingLevel: "high",
    });
  });
  it("keeps unparseable settings intact when no backup can be written", async () => {
    await mkdir(join(settingsPath, ".."), { recursive: true });
    await writeFile(settingsPath, "{ not json");
    vi.spyOn(nodeFs, "copyFileSync").mockImplementation(() => {
      throw new Error("backup denied");
    });
    const write = vi.spyOn(nodeFs, "writeFileSync");

    expect(setup.updateSettings(settingsPath)).toBe(false);
    expect(write).not.toHaveBeenCalled();
    expect(await readFile(settingsPath, "utf8")).toBe("{ not json");
  });
  it("reports a failed settings write instead of claiming success", async () => {
    vi.spyOn(nodeFs, "writeFileSync").mockImplementation(() => {
      throw new Error("read-only filesystem");
    });
    expect(setup.updateSettings(settingsPath)).toBe(false);
  });
  it("leaves the previous settings and no temporary file when the final rename fails", async () => {
    await mkdir(join(settingsPath, ".."), { recursive: true });
    await writeFile(settingsPath, '{"theme":"dark"}');
    vi.spyOn(nodeFs, "renameSync").mockImplementation(() => {
      throw new Error("rename denied");
    });
    expect(setup.updateSettings(settingsPath)).toBe(false);
    expect(await readFile(settingsPath, "utf8")).toBe('{"theme":"dark"}');
    expect(await readdir(join(settingsPath, ".."))).toEqual(["settings.json"]);
  });
  it("ends settings with a newline and leaves no temporary file", async () => {
    expect(setup.updateSettings(settingsPath)).toBe(true);
    expect(await readFile(settingsPath, "utf8")).toMatch(/\}\n$/);
    expect(await readdir(join(settingsPath, ".."))).toEqual(["settings.json"]);
  });
  it.runIf(process.platform !== "win32")("writes through a symlink and keeps the file mode", async () => {
    const dotfile = join(temp.path, "dotfiles-settings.json");
    await writeFile(dotfile, '{"theme":"dark"}');
    await chmod(dotfile, 0o600);
    await mkdir(join(settingsPath, ".."), { recursive: true });
    await symlink(dotfile, settingsPath);
    expect(setup.updateSettings(settingsPath)).toBe(true);
    expect((await lstat(settingsPath)).isSymbolicLink()).toBe(true);
    expect(JSON.parse(await readFile(dotfile, "utf8"))).toMatchObject({ theme: "dark", defaultProvider: "xai" });
    expect((await stat(dotfile)).mode & 0o777).toBe(0o600);
  });
  it.runIf(process.platform !== "win32")("follows a symlink whose target does not exist yet", async () => {
    const dotfile = join(temp.path, "dotfiles-settings.json");
    await mkdir(join(settingsPath, ".."), { recursive: true });
    await symlink("../../dotfiles-settings.json", settingsPath);
    expect(setup.updateSettings(settingsPath)).toBe(true);
    expect((await lstat(settingsPath)).isSymbolicLink()).toBe(true);
    expect(JSON.parse(await readFile(dotfile, "utf8"))).toMatchObject({ defaultProvider: "xai" });
  });
  it.runIf(process.platform !== "win32")("keeps the file's owner when run as root", async () => {
    await mkdir(join(settingsPath, ".."), { recursive: true });
    await writeFile(settingsPath, '{"theme":"dark"}');
    const { uid, gid } = await stat(settingsPath);
    vi.spyOn(process, "getuid").mockReturnValue(0);
    const chown = vi.spyOn(nodeFs, "chownSync").mockImplementation(() => {});
    expect(setup.updateSettings(settingsPath)).toBe(true);
    expect(chown).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(/\.tmp$/), uid, gid);
  });
  it("looks pi up with the platform's own command", () => {
    const run = vi.fn((command: string) => ({ status: command === "where" ? 0 : 1 }));
    expect(setup.checkPi("win32", run)).toBe(true);
    expect(setup.checkPi("linux", run)).toBe(false);
    expect(run.mock.calls.map(([command]) => command)).toEqual(["where", "which"]);
  });
  it("lists every opt-in tool and command in the next steps", () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    setup.printNextSteps();
    const text = log.mock.calls.flat().join("\n");
    for (const name of XAI_NETWORK_TOOL_NAMES) {
      expect(text).toContain(name === "xai_grok_web_search" ? "web_search" : name);
    }
    for (const command of ["/xai-tools", "/xai-usage", "/xai-voice", "/xai-talk"]) {
      expect(text).toContain(command);
    }
  });
});
