import { createRequire } from "node:module";
import nodeFs from "node:fs";
import { chmod, lstat, mkdir, readFile, readdir, readlink, stat, symlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTempDir } from "../fixtures/temp";
const require = createRequire(import.meta.url);
const setup = require("../../bin/setup.js") as {
  getNpmPackageName(source: string): string | undefined;
  pruneDuplicatePackageEntries(entries: any[], settingsPath: string, packageName?: string): any;
  updateSettings(path: string): boolean;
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
});

describe("atomic settings write", () => {
  const original = JSON.stringify({ theme: "dark", nested: { keep: [1, 2] }, defaultProvider: "anthropic" });
  const updated = {
    theme: "dark",
    nested: { keep: [1, 2] },
    defaultProvider: "anthropic",
    packages: ["npm:pi-xai-oauth"],
  };
  let agentDir: string;
  beforeEach(async () => {
    agentDir = join(settingsPath, "..");
    await mkdir(agentDir, { recursive: true });
  });

  it("renames a complete sibling file into place with a trailing newline", async () => {
    await writeFile(settingsPath, original);
    const realRename = nodeFs.renameSync;
    const rename = vi.spyOn(nodeFs, "renameSync").mockImplementation((from, to) => {
      expect(nodeFs.readFileSync(settingsPath, "utf8")).toBe(original);
      expect(JSON.parse(nodeFs.readFileSync(from, "utf8"))).toEqual(updated);
      realRename(from, to);
    });

    expect(setup.updateSettings(settingsPath)).toBe(true);
    expect(rename).toHaveBeenCalledOnce();
    expect(dirname(String(rename.mock.calls[0][0]))).toBe(dirname(String(rename.mock.calls[0][1])));
    expect(await readFile(settingsPath, "utf8")).toBe(`${JSON.stringify(updated, null, 2)}\n`);
    expect(await readdir(agentDir)).toEqual(["settings.json"]);
  });

  it.each(["fsyncSync", "renameSync"] as const)("keeps the original and removes the temp file when %s fails", async (method) => {
    await writeFile(settingsPath, original);
    const failing = vi.spyOn(nodeFs, method).mockImplementation(() => {
      throw new Error("disk failure");
    });
    expect(setup.updateSettings(settingsPath)).toBe(false);
    expect(failing).toHaveBeenCalledOnce();
    expect(await readFile(settingsPath, "utf8")).toBe(original);
    expect(await readdir(agentDir)).toEqual(["settings.json"]);
  });

  it.skipIf(process.platform === "win32").each([0o600, 0o664])("preserves file mode %o", async (mode) => {
    await writeFile(settingsPath, original);
    await chmod(settingsPath, mode);
    expect(setup.updateSettings(settingsPath)).toBe(true);
    expect((await stat(settingsPath)).mode & 0o777).toBe(mode);
    expect(JSON.parse(await readFile(settingsPath, "utf8"))).toEqual(updated);
  });

  it.skipIf(process.platform === "win32" || process.getuid?.() === 0)("does not replace a read-only file", async () => {
    await writeFile(settingsPath, original);
    await chmod(settingsPath, 0o444);
    expect(setup.updateSettings(settingsPath)).toBe(false);
    expect(await readFile(settingsPath, "utf8")).toBe(original);
  });

  it.skipIf(process.platform === "win32").each([
    ["present", original],
    ["missing", undefined],
  ])("writes through a symlink whose target is %s", async (_label, contents) => {
    const dotfiles = join(temp.path, "dotfiles");
    const target = join(dotfiles, "pi-settings.json");
    const link = "../../dotfiles/pi-settings.json";
    await mkdir(dotfiles);
    if (contents) await writeFile(target, contents);
    await symlink(link, settingsPath);

    expect(setup.updateSettings(settingsPath)).toBe(true);
    expect((await lstat(settingsPath)).isSymbolicLink()).toBe(true);
    expect(await readlink(settingsPath)).toBe(link);
    expect(JSON.parse(await readFile(target, "utf8")).packages).toEqual(["npm:pi-xai-oauth"]);
    expect(await readdir(dotfiles)).toEqual(["pi-settings.json"]);
    expect(await readdir(agentDir)).toEqual(["settings.json"]);
  });
});
