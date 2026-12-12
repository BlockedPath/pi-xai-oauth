import { execFileSync } from "node:child_process";
import { mkdir, readFile, readdir, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTempDir } from "../fixtures/temp";

const cli = join(import.meta.dirname, "../../bin/setup.js");
let project: Awaited<ReturnType<typeof createTempDir>>;

beforeEach(async () => {
  project = await createTempDir("pi-scaffold-");
});
afterEach(async () => project.cleanup());

function scaffold() {
  return execFileSync(process.execPath, [cli, "--scaffold", "--yes"], {
    cwd: project.path,
    env: {
      HOME: project.path,
      USERPROFILE: project.path,
      PI_CODING_AGENT_DIR: join(project.path, ".pi", "agent"),
      PATH: project.path,
      SystemRoot: process.env.SystemRoot,
    },
    encoding: "utf8",
    stdio: "pipe",
  });
}

describe("setup --scaffold", () => {
  it("creates only advisory files without assuming a package, branch or completed work", async () => {
    scaffold();
    expect((await readdir(project.path)).sort()).toEqual([".scaffold", "AGENTS.md"]);
    const notes = join(project.path, ".scaffold");
    const names = (await readdir(notes)).sort();
    expect(names).toEqual(["constraints.md", "context.md", "plan.md", "progress.md"]);
    const guidance = await readFile(join(project.path, "AGENTS.md"), "utf8");
    for (const name of names) expect(guidance).toContain(`.scaffold/${name}`);
    const contents = await Promise.all(names.map((name) => readFile(join(notes, name), "utf8")));
    expect([guidance, ...contents].join("\n")).not.toMatch(/pi-xai-oauth|grok-4|bin\/setup|feature\/your-task|\[x\]/i);
  });

  it("fills gaps without replacing project instructions or previous work on reruns", async () => {
    const notes = join(project.path, ".scaffold");
    await mkdir(notes);
    await writeFile(join(project.path, "AGENTS.md"), "Local rules");
    await writeFile(join(notes, "plan.md"), "My plan");
    scaffold();
    await writeFile(join(notes, "context.md"), "New findings");
    scaffold();
    expect(await readFile(join(project.path, "AGENTS.md"), "utf8")).toBe("Local rules");
    expect(await readFile(join(notes, "plan.md"), "utf8")).toBe("My plan");
    expect(await readFile(join(notes, "context.md"), "utf8")).toBe("New findings");
  });

  it.skipIf(process.platform === "win32")("does not write through a dangling instruction link", async () => {
    await symlink("absent.md", join(project.path, "AGENTS.md"));
    scaffold();
    expect(await readdir(project.path)).not.toContain("absent.md");
  });

  it.skipIf(process.platform === "win32")("refuses a linked notes directory before creating files", async () => {
    const target = join(project.path, "other");
    await mkdir(target);
    await symlink(target, join(project.path, ".scaffold"), "dir");
    expect(scaffold).toThrow(/local .scaffold directory/);
    expect(await readdir(target)).toEqual([]);
    expect(await readdir(project.path)).not.toContain("AGENTS.md");
  });
});
