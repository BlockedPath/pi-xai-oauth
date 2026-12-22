#!/usr/bin/env node

/**
 * pi-xai-oauth — One-command installer for xAI tools/usage + optional OAuth catalog
 * --scaffold writes project guidance independently of Pi installation.
 */

const { execSync, spawnSync } = require("child_process");
const { randomUUID } = require("crypto");
const fs = require("fs");
const path = require("path");
const os = require("os");

const DISTRIBUTION_PACKAGE_NAMES = Object.freeze([
  "pi-xai-oauth",
  "@blockedpath/pi-xai-oauth",
]);
const packageManifest = JSON.parse(
  fs.readFileSync(path.join(__dirname, "..", "package.json"), "utf8"),
);
if (!DISTRIBUTION_PACKAGE_NAMES.includes(packageManifest.name)) {
  throw new Error(`Unsupported pi-xai-oauth distribution name: ${packageManifest.name}`);
}
const PACKAGE_NAME = packageManifest.name;
const NPM_SPEC = `npm:${PACKAGE_NAME}`;
/** Pi's built-in SuperGrok/X Premium provider used for normal chat. */
const BUNDLED_XAI_PROVIDER = "xai";
/** Package-owned OAuth catalog/stream provider (optional). */
const PACKAGE_OAUTH_PROVIDER = "xai-auth";
const DEFAULT_XAI_MODEL = "grok-4.6";
const DEFAULT_THINKING_LEVEL = "high";
const SETTINGS_PATH = path.join(os.homedir(), ".pi/agent/settings.json");

// ANSI colors
const colors = {
  green: "\x1b[32m",
  cyan: "\x1b[36m",
  yellow: "\x1b[33m",
  red: "\x1b[31m",
  reset: "\x1b[0m",
  bold: "\x1b[1m",
};

function color(text, c) {
  return `${colors[c] || ""}${text}${colors.reset}`;
}

function printHeader() {
  console.log(`\n${color("🚀  pi-xai-oauth", "cyan")} — ${color("xAI tools + usage for pi", "bold")}\n`);
  console.log("   Installs opt-in xAI tools and /xai-usage alongside Pi's built-in xAI chat.");
  console.log(`   Optional package-owned catalog/stream remains available as ${PACKAGE_OAUTH_PROVIDER}.\n`);
}

/**
 * Report whether pi is on PATH. Only the locator runs: on Windows pi is usually a
 * .cmd shim, which Node refuses to spawn without a shell.
 */
function checkPi({ platform = process.platform, spawn = spawnSync } = {}) {
  const locator = platform === "win32" ? "where" : "which";
  return spawn(locator, ["pi"], { stdio: "ignore", windowsHide: true }).status === 0;
}

function installPackage() {
  console.log(color("📦 Installing pi-xai-oauth into pi...", "cyan"));
  try {
    // execSync runs through cmd.exe on Windows, so it also resolves the pi.cmd shim.
    // NPM_SPEC is limited to the fixed distribution names above.
    execSync(`pi install ${NPM_SPEC}`, { stdio: "inherit" });
    console.log(color("\n✅ Package installed successfully!", "green"));
    return true;
  } catch (err) {
    console.error(color(`\n❌ Failed to run 'pi install': ${err && err.message ? err.message : err}`, "red"));
    console.log(`Please run manually:  ${color(`pi install ${NPM_SPEC}`, "yellow")}`);
    return false;
  }
}

function getPackageEntrySource(entry) {
  if (typeof entry === "string") return entry;
  if (entry && typeof entry === "object" && typeof entry.source === "string") return entry.source;
  return undefined;
}

function getNpmPackageName(source) {
  if (typeof source !== "string" || !source.startsWith("npm:")) return undefined;
  const spec = source.slice("npm:".length);
  if (spec.startsWith("@")) {
    const slashIndex = spec.indexOf("/");
    if (slashIndex === -1) return spec;
    const versionIndex = spec.indexOf("@", slashIndex + 1);
    return versionIndex === -1 ? spec : spec.slice(0, versionIndex);
  }
  const versionIndex = spec.indexOf("@");
  return versionIndex === -1 ? spec : spec.slice(0, versionIndex);
}

function resolveLocalPackageJson(source, settingsPath = SETTINGS_PATH) {
  if (typeof source !== "string") return undefined;
  if (source.startsWith("npm:") || source.startsWith("git:") || /^[a-z]+:\/\//i.test(source)) return undefined;

  const expanded = source.startsWith("~/") ? path.join(os.homedir(), source.slice(2)) : source;
  const resolved = path.resolve(path.dirname(settingsPath), expanded);

  try {
    const stat = fs.statSync(resolved);
    return stat.isDirectory() ? path.join(resolved, "package.json") : path.join(path.dirname(resolved), "package.json");
  } catch {
    return undefined;
  }
}

function packageAliasesFor(packageName) {
  return DISTRIBUTION_PACKAGE_NAMES.includes(packageName)
    ? new Set(DISTRIBUTION_PACKAGE_NAMES)
    : new Set([packageName]);
}

function isLocalPackageNamed(source, packageName = PACKAGE_NAME, settingsPath = SETTINGS_PATH) {
  const packageJsonPath = resolveLocalPackageJson(source, settingsPath);
  if (!packageJsonPath) return false;

  try {
    const pkg = JSON.parse(fs.readFileSync(packageJsonPath, "utf8"));
    return packageAliasesFor(packageName).has(pkg.name);
  } catch {
    return false;
  }
}

function pruneDuplicatePackageEntries(packages, settingsPath = SETTINGS_PATH, packageName = PACKAGE_NAME) {
  const aliases = packageAliasesFor(packageName);
  const npmPackageNames = packages.map((entry) => getNpmPackageName(getPackageEntrySource(entry)));
  const preferredName = npmPackageNames.includes(packageName)
    ? packageName
    : npmPackageNames.find((name) => aliases.has(name));
  let retainedNpmPackage = false;
  let addedNpmPackage = false;
  const removed = [];
  const next = [];

  for (const entry of packages) {
    const source = getPackageEntrySource(entry);
    const npmPackageName = getNpmPackageName(source);
    if (aliases.has(npmPackageName)) {
      if (!retainedNpmPackage && npmPackageName === preferredName) {
        retainedNpmPackage = true;
        next.push(entry);
      } else {
        removed.push(source);
      }
      continue;
    }

    if (isLocalPackageNamed(source, packageName, settingsPath)) {
      removed.push(source);
      continue;
    }

    next.push(entry);
  }

  if (!retainedNpmPackage) {
    next.push(`npm:${packageName}`);
    addedNpmPackage = true;
  }

  return { packages: next, removed, addedNpmPackage };
}

/** Follow symlinks, including dangling ones, to the file a direct write would reach. */
function resolveWriteTarget(filePath) {
  try {
    return fs.realpathSync(filePath);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  let link;
  try {
    link = fs.readlinkSync(filePath);
  } catch {
    return filePath;
  }
  return resolveWriteTarget(path.resolve(fs.realpathSync(path.dirname(filePath)), link));
}

/** Atomically replace a file's contents, keeping its symlink, mode, and owner. */
function writeFileAtomic(filePath, contents) {
  const target = resolveWriteTarget(filePath);
  const existing = fs.statSync(target, { throwIfNoEntry: false });
  // A rename would otherwise replace a file the user made read-only.
  if (existing) fs.accessSync(target, fs.constants.W_OK);
  const tempPath = path.join(path.dirname(target), `.${path.basename(target)}-${process.pid}-${randomUUID()}.tmp`);
  let fd;
  try {
    fd = fs.openSync(tempPath, "wx", existing ? 0o600 : 0o666);
    fs.writeFileSync(fd, contents, "utf8");
    if (existing && process.platform !== "win32") {
      // Under sudo, do not leave the user's settings owned by root.
      if (process.getuid() === 0) fs.fchownSync(fd, existing.uid, existing.gid);
      fs.fchmodSync(fd, existing.mode & 0o7777);
    }
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = undefined;
    fs.renameSync(tempPath, target);
  } catch (error) {
    try {
      if (fd !== undefined) fs.closeSync(fd);
    } catch {
      // Report the original failure.
    }
    try {
      fs.rmSync(tempPath, { force: true });
    } catch {
      // Report the original failure.
    }
    throw error;
  }
}

function updateSettings(settingsPath = SETTINGS_PATH) {
  console.log(color("\n⚙️  Configuring pi settings...", "cyan"));

  let settings = {};

  if (fs.existsSync(settingsPath)) {
    try {
      // Pi strips a leading UTF-8 BOM (e.g. from Windows Notepad) before parsing.
      settings = JSON.parse(fs.readFileSync(settingsPath, "utf8").replace(/^\uFEFF/, ""));
    } catch (e) {
      const backupPath = `${settingsPath}.bak-${new Date().toISOString().replace(/[:.]/g, "-")}`;
      try {
        fs.copyFileSync(settingsPath, backupPath);
        console.log(color(`   Warning: Could not parse existing settings.json (${e.message}); backed it up to ${backupPath}`, "yellow"));
      } catch (backupError) {
        console.error(color(`   ❌ Could not parse existing settings.json (${e.message}) and could not back it up (${backupError.message}).`, "red"));
        console.log(`   Fix or move ${settingsPath} and re-run, or configure pi manually.\n`);
        return false;
      }
    }
  }

  let changed = false;

  if (!Array.isArray(settings.packages)) {
    settings.packages = [];
  }

  const packagePrune = pruneDuplicatePackageEntries(settings.packages, settingsPath);
  if (packagePrune.removed.length > 0) {
    settings.packages = packagePrune.packages;
    changed = true;
    for (const source of packagePrune.removed) {
      console.log(color(`   - Removed duplicate ${PACKAGE_NAME} package entry: ${source}`, "yellow"));
    }
  }

  if (packagePrune.addedNpmPackage) {
    settings.packages = packagePrune.packages;
    changed = true;
    console.log(color(`   + Added ${NPM_SPEC} to packages`, "green"));
  }

  // Prefer Pi's built-in xAI chat when no provider is configured. Never overwrite
  // an existing choice — including package-owned xai-auth or any other provider.
  const hadProvider = typeof settings.defaultProvider === "string" && settings.defaultProvider.trim() !== "";
  if (!hadProvider) {
    settings.defaultProvider = BUNDLED_XAI_PROVIDER;
    changed = true;
    console.log(color(`   + Set defaultProvider: ${BUNDLED_XAI_PROVIDER}`, "green"));
  } else if (settings.defaultProvider === PACKAGE_OAUTH_PROVIDER) {
    console.log(color(`   (Keeping defaultProvider: ${PACKAGE_OAUTH_PROVIDER})`, "reset"));
  }

  // The model/thinking defaults are only coherent alongside an xAI provider.
  // Seeding them next to an unrelated provider (e.g. anthropic) would leave the
  // user on an impossible provider/model pair, so scope the writes:
  //   - provider newly seeded here  -> this package owns the whole selection
  //   - existing xAI provider       -> only fill in blanks, never replace a choice
  //   - existing non-xAI provider   -> leave the selection untouched
  const usesXaiProvider =
    settings.defaultProvider === BUNDLED_XAI_PROVIDER ||
    settings.defaultProvider === PACKAGE_OAUTH_PROVIDER;
  const ownsModelSelection = !hadProvider;

  if (ownsModelSelection || usesXaiProvider) {
    const blank = (value) => typeof value !== "string" || value.trim() === "";

    if ((ownsModelSelection || blank(settings.defaultModel)) && settings.defaultModel !== DEFAULT_XAI_MODEL) {
      settings.defaultModel = DEFAULT_XAI_MODEL;
      changed = true;
      console.log(color(`   + Set defaultModel: ${DEFAULT_XAI_MODEL}`, "green"));
    }

    if (
      (ownsModelSelection || blank(settings.defaultThinkingLevel)) &&
      settings.defaultThinkingLevel !== DEFAULT_THINKING_LEVEL
    ) {
      settings.defaultThinkingLevel = DEFAULT_THINKING_LEVEL;
      changed = true;
      console.log(color(`   + Set defaultThinkingLevel: ${DEFAULT_THINKING_LEVEL}`, "green"));
    }
  }

  if (changed) {
    try {
      const dir = path.dirname(settingsPath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      writeFileAtomic(settingsPath, `${JSON.stringify(settings, null, 2)}\n`);
      console.log(color("   ✅ Settings updated!", "green"));
    } catch (e) {
      console.error(color(`   ❌ Could not write settings.json: ${e.message}`, "red"));
      console.log(`   Configure ${settingsPath} manually and re-run if needed.\n`);
      return false;
    }
  } else {
    console.log(color("   (Settings already configured)", "reset"));
  }
  return true;
}

function printNextSteps(nonInteractive = false) {
  console.log(`\n${color("🎉  Setup complete!", "green")}\n`);

  if (!nonInteractive) {
    console.log("Next steps:\n");
    console.log(`   ${color("1.", "bold")} Authenticate for chat (Pi built-in xAI):`);
    console.log(`      ${color("pi", "cyan")}`);
    console.log("      Then run /login xai if supported. On older Pi, use the /login menu.\n");
    console.log(`   ${color("2.", "bold")} Optional package-owned OAuth catalog/stream:`);
    console.log("      For this package's Responses catalog, choose xai-auth in /login.");
    console.log("      Prefer browser (default) or device code.\n");
    console.log(`   ${color("3.", "bold")} Use package tools and subscription usage on either provider:`);
    console.log("      /xai-tools   — opt-in network tools (web/X search, images, video, speech, etc.)");
    console.log("      /xai-usage   — SuperGrok subscription usage");
    console.log("      /xai-voice   — Dictate into the prompt");
    console.log("      /xai-talk    — Talk with Grok by voice\n");
    console.log(`   ${color("4.", "bold")} Check the selected provider and model with /model`);
    console.log();
  } else {
    console.log("Package tools, /xai-usage, /xai-voice, and /xai-talk are installed. Chat defaults to Pi's built-in xAI provider when unset.\n");
  }

  console.log("Optional tools available through /xai-tools:");
  console.log("   • xai_generate_text     — Generate text with full reasoning");
  console.log("   • xai_multi_agent       — Multi-agent research with web/X tools");
  console.log("   • web_search            — Native xAI web search");
  console.log("   • xai_x_search          — Native X/Twitter search");
  console.log("   • xai_code_execution    — Native code interpreter");
  console.log("   • xai_generate_image    — Image generation");
  console.log("   • xai_edit_image        — Bounded local PNG/JPEG image editing");
  console.log("   • xai_image_to_video    — Animate one local image");
  console.log("   • xai_text_to_speech    — Speak text with a Grok voice");
  console.log("   • xai_transcribe_audio  — Transcribe one local audio file");
  console.log("   • xai_analyze_image     — Image analysis");
  console.log("   • xai_critique          — Structured critique");
  console.log("   • xai_deep_research     — Deep research with web/X tools\n");
  console.log(`   Update later: ${color(`pi update ${NPM_SPEC}`, "yellow")}\n`);
}

function generateScaffold(nonInteractive = false) {
  const templates = {
    ".scaffold/plan.md": `# Implementation plan

- [ ] Confirm the goal, scope and acceptance criteria.
- [ ] Identify the working example and tests for the affected area.
- [ ] Make the change and verify the result.
`,
    ".scaffold/constraints.md": `# Constraints

- Read applicable project instructions before editing. Preserve existing approval rules and safety limits.
- Never commit credentials or include secrets in notes.
- In Git repositories, confirm the feature branch and preserve unrelated work.
- Record project-specific constraints here. Investigate tool and subagent failures before proceeding.
- Review the diff and obtain any required approvals before merging.
`,
    ".scaffold/progress.md": `# Progress

Record completed work, commands run, results and remaining steps after each significant change.
`,
    ".scaffold/context.md": `# Handoff

Record the task, working directory, relevant paths, decisions and open questions.
Verify the current checkout before resuming earlier work.
`,
    "AGENTS.md": `# Project instructions

Check the repository documentation, manifests, lockfiles and CI for the project's setup and test commands.
Add verified commands and links to working examples here.

- Review .scaffold/constraints.md before editing.
- Keep the task and acceptance criteria in .scaffold/plan.md.
- Update .scaffold/progress.md after each major step.
- Leave handoff notes in .scaffold/context.md.
`,
  };

  try {
    fs.mkdirSync(".scaffold", { recursive: true });
    if (!fs.lstatSync(".scaffold").isDirectory()) {
      throw new Error("Expected a local .scaffold directory.");
    }
    for (const [filename, content] of Object.entries(templates)) {
      try {
        fs.writeFileSync(filename, content, { flag: "wx" });
        console.log(color(`   + Generated ${filename}`, "green"));
      } catch (error) {
        if (error.code !== "EEXIST") throw error;
        console.log(color(`   (Skipped existing ${filename})`, "yellow"));
      }
    }
    if (!nonInteractive) {
      console.log("Review the guidance and add this project's commands to AGENTS.md.");
    }
  } catch (err) {
    console.error(color("\n❌ Scaffolding generation failed:", "red"), err.message);
    process.exit(1);
  }
}

function printHelp() {
  console.log(`\n${color("pi-xai-oauth", "cyan")} — CLI for xAI tools/usage setup and agent scaffolding\n`);
  console.log("Usage:");
  console.log(`  npx ${PACKAGE_NAME}              Install package + seed native xAI chat defaults when unset`);
  console.log(`  npx ${PACKAGE_NAME} --scaffold   Create missing AGENTS.md and .scaffold/ notes here`);
  console.log(`  npx ${PACKAGE_NAME} --yes        Non-interactive / automated mode`);
  console.log(`  npx ${PACKAGE_NAME} --help       Show this help\n`);
  console.log("Examples:");
  console.log(`  npx ${PACKAGE_NAME} --scaffold   # run from the target project root\n`);
}

function main() {
  const args = process.argv.slice(2);
  const yes = args.includes("--yes") || args.includes("-y");
  const scaffold = args.includes("--scaffold") || args.includes("-s");
  const help = args.includes("--help") || args.includes("-h");

  if (help) {
    printHelp();
    return;
  }

  if (scaffold) {
    generateScaffold(yes);
    return;
  }

  printHeader();

  if (!checkPi()) {
    console.log(color("❌ 'pi' command not found in PATH.", "red"));
    console.log("Please install pi first → https://pi.dev\n");
    process.exit(1);
  }

  if (!installPackage()) {
    process.exit(1);
  }

  if (!updateSettings()) {
    process.exit(1);
  }

  printNextSteps(yes);
}

if (require.main === module) {
  main();
}

module.exports = {
  DISTRIBUTION_PACKAGE_NAMES,
  PACKAGE_NAME,
  NPM_SPEC,
  checkPi,
  getNpmPackageName,
  isLocalPackageNamed,
  pruneDuplicatePackageEntries,
  updateSettings,
  printNextSteps,
};
