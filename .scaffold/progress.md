# Long request idle timeout — 2026-12-22

- On `fix/long-request-idle-timeout` (from `428ce5b`): Pi ends any request that receives no bytes for 5 minutes, so the 60-minute deadline never applied to long research calls. `createXaiResponse` now streams and returns the final event's response (`extensions/xai/responses/event-stream.ts`).
- If Pi's idle timeout still fires, the error names the setting. This also covers image generation, which cannot stream.
- `isXaiMultiAgentModel` matches the plural "multi-agents" again.
- Checked with Pi's real HTTP layer against a slow local server at the default limit: the old request failed at 301 seconds, and a stream with an event every 60 seconds finished at 345.
- Not checked against live xAI. Its docs do not say how often a multi-agent call sends events, so a silent gap over 5 minutes would still fail, now with the clear error.

# December audit follow-up — 2026-12-22

- On `fix/audit-issues-298-307`: a second implementation of the same issues was open when #323 merged. The branch takes main's version and keeps only what #323 lacked.
- Added: cancelling as a video DNS lookup starts, dangling `settings.json` symlinks and file ownership under `sudo`, malformed HTTPS image URLs, multi-agent models recognized by display name, and a 60-minute JSON request deadline instead of 15.

# December audit issues — 2026-12-22

- On `fix/december-audit-issues` (from `9951191`): #299, #300 and #302–#307 are fixed with regression tests, 29 of which fail on the old source. #301 was already fixed by #314.
- #298: agents may not edit `publish.yml`, so the maintainer applied the patch that pins its actions and drops checkout credentials. It first runs at the next release. The matching `ci.yml` version comments were wrong and are corrected.
- The redirect guard cannot detect whether another extension's `fetch` wrapper still calls it, so a new stream always puts a guard on the outside and removes it afterwards.
- `scripts/check.sh`, `compatibility:check` and the packed boundaries at Pi 0.80.1 and 1.10.0 passed. Login, voice, image and video changes were tested against fixtures only.

# Long-running session setup — 2026-12-21

- On `chore/long-session-setup`: `publish.yml` waits for the `release` environment, `scripts/check.sh` collects the PR checks, and a cloud-only Stop hook, a `verify` skill and `REVIEW.md` are tracked in the repo.
- Before merging: create the `release` environment in GitHub. After merging and before the next release: name it in npm's trusted publisher settings. Neither is done by this branch.

# Release 1.7.6 — 2026-12-21

- Prepared the patch release from `977098f` for Pi 1.8, 1.9, and 1.10 support in #317 and the development dependency updates through #320.
- Main CI and local release gates passed. Local checks covered 1,148 tests in normal and strict modes, coverage, typecheck, CLI and loader checks, package and mirror parity, and packed Pi 0.80.1 and 1.10.0 with seven RPC tests on each.
- After release PR checks and merge, publish v1.7.6 through the GitHub release workflow for npm and the scoped GitHub Packages mirror.

# Pi 1.8–1.10 support & dependency audit — 2026-12-14

- Audited all 6 open Dependabot PRs (`#308`–`#313`): rebased and merged `#311` (`ai` 7.1.3), `#310` (`@types/node` 26.6.12), `#308` (`vitest` / `@vitest/coverage-v8` 5.1.2), `#309` (`@ai-sdk/openai` 4.0.133), and `#312` (`e2e` 0.26.1); closed `#313` (policy violation / split Pi peers).
- Merged `#316` adding dev-only `overrides` for `cross-spawn` (`^7.1.2`) and `minimatch` (`^11.0.10`), clearing all 5 Dependabot security alerts (`npm audit`: 0 vulnerabilities).
- Reviewed Pi `1.8.0`, `1.9.0`, `1.9.1`, and `1.10.0` changelogs (`getShellConfig`, `SessionManager.open`, `openrouter-images`, `codemode` `reachesTools` are unused here; built-in `xai` thinking levels unchanged) and ran clean packed candidate checks at `1.8.0`, `1.9.1`, and `1.10.0` (all passed).
- Widening aligned Pi 1.x peer interval to `>=1.0.0 <1.11.0`, moving `policy.latest` and exact Pi dev dependencies to `1.10.0`, and setting `1.11.0` as the new upper sentinel on `chore/support-pi-1.10`.

# Release 1.7.5 — 2026-12-12

- Prepared the patch release from `0408807` for the scaffold and packaging fixes in #314. Both registries use the existing GitHub release workflow.
- Local release gates passed, including 1,138 unit tests in normal and strict mode, coverage, typecheck, mirror parity and both packed Pi boundaries with all seven RPC tests each.

# Instruction and setup audit — 2026-12-12

- Reviewed the single tracked npm package, inherited instructions, local skill, CI, setup templates and packed output on `codex/update`. Baseline tests, typecheck and offline RPC passed.
- Research and plan review identified stale CLI examples, fictional scaffold progress and local configuration in the tarball. Preserve prior notes, fixtures and approval gates.
- Reproduced stale scaffold output and a dangling-link write. All four scaffold regressions and the pack check now pass. Removed the obsolete sanitizer after tracing its last caller to the hook removed in a5dbb7b.
- Consolidated developer and release instructions, corrected Pi command and provider examples, and mapped offline tests to their implementation paths. Packed Pi 0.80.1 and 1.7.0 checks passed.
- Clean strict install with npm 11.6.2, 1,138 local unit tests, loader, CLI, typecheck, coverage, 7 offline RPC tests, package/mirror and negative peer checks passed. All 81 local links resolved. A fresh CSV walkthrough found the intended suites (34 unit tests plus the isolated RPC case passed).
- No live xAI or microphone checks. The conduct reporting contact remains a maintainer decision. Local skills, ignored prototypes and other worktrees were left intact.

---

Earlier entries are historical. Unchecked release steps do not authorize publication.

# Execution Progress — v1.7.4 release with Pi 1.7 support

**Branch:** `claude/release-1-7-4` (from `main` @ 0cf5918)

- [x] User asked to close #290, review Pi 1.7.0, and release ("All of them"). #290 was already closed when checked. Pi 1.7.0 changelogs reviewed: its one breaking change removes Pi's install telemetry (`/api/report-install`, `enableInstallTelemetry`, `PI_TELEMETRY`), unused here; `PI_CODING_AGENT_DIR` (loader, CLI, e2e harnesses) still works beside the new `--agent-dir`; no built-in `xai` thinking-level changes. Clean packed candidate passed (1130 passed / 1 skipped, loader, CLI on Pi 1.7.0, e2e 7/7, typecheck).
- [x] Range `>=1.0.0 <1.8.0`, `latest` 1.7.0, upper sentinel 1.8.0; package version 1.7.4; CHANGELOG Unreleased dated as `1.7.4 - 2026-11-28` (UTC publication date); README banner, compatibility, and Updating sections. Lockfile: main's lock plus a lock-only update (npm 12.2.3), validated with `npx npm@11.6.2 ci --strict-peer-deps --dry-run`; only the root version and Pi packages move.
- [ ] After merge: tag `v1.7.4` on main and publish the GitHub Release (`publish.yml` runs on `release: published` and publishes npmjs plus the GitHub Packages mirror).

# Execution Progress — Pi 1.6 support (supersedes Dependabot #290)

**Branch:** `claude/pi-1-6-0-support-20c009` (from `main` @ 1383e1e)

- [x] Reviewed the pi-ai and pi-coding-agent changelogs for 1.6.0 and 1.6.1. 1.6.0's breaking change (component `render()` returns `readonly string[]`, `Container` caches its array) is a no-op here: the `/xai-tools` and voice overlays build fresh arrays and never subclass `Container` or mutate Pi output. 1.6.1's removed `showCacheMissNotices`/`SettingsManager` accessors are unused. Every Pi value import is unchanged (`openAIResponsesApi`, optional `normalizeContext`, the read/write/bash/ls tool definitions, `convertToPng`, `resizeImage`, `getAgentDir`), extension tools omit `constrainedSampling` (1.6.0 strict fallback irrelevant), and neither release touches built-in `xai` thinking levels.
- [x] Clean packed candidate runs passed at 1.6.0 and 1.6.1 (1126 passed / 1 skipped, loader, CLI update dispatch, e2e 7/7, typecheck).
- [x] Scope deviation: the CI `policy` registry gate requires `latest` to be the newest published release inside the range, and 1.6.1 was already out, so the range is `>=1.0.0 <1.7.0` with `latest` 1.6.1 and upper sentinel 1.7.0 (not `latest` 1.6.0). The lockfile is main's lock with a lock-only update (`npm install --package-lock-only --strict-peer-deps`, npm 12.2.3) and is validated with CI's `npx npm@11.6.2 ci --strict-peer-deps --dry-run`. Only Pi packages and their transitive deps (`openai`, `@google/genai`, `undici`, `ws`) move. The first push regenerated it with npm 11.6.2 on macOS, which dropped `@emnapi/core` and `@emnapi/runtime` (deps of the wasm32-wasi rolldown binding), so CI's `npm ci` rejected it. The branch merges `main` (`cb2abb8`, `ai` 7.0.181) instead of force-pushing.
- [x] Local gates on the widened tree: `npm test` (73 files / 1131 tests, loader, CLI on Pi 1.6.1), `npm run typecheck`, `npm run compatibility:check` (registry accepts exact 1.6.1; strict installs reject 0.79.10, 0.85.0, 0.88.0, 0.99.0, and the 1.7.0 sentinel; GitHub mirror parity), and `npm run compatibility:boundaries` with npm 11.6.2: Pi 0.80.1 (1127 passed, 4 skips) and Pi 1.6.1 (1130 passed, 1 skip), e2e 7/7 and typecheck at both.
- [ ] Follow-up: Pi 1.7.0 (published 2026-11-27) is the new upper sentinel and needs its own review.

# Execution Progress — adversarial review fixes (setup dup, stranded drop-in)

**Branch:** `fix/review-tailscale-setup-restart` (from `main` @ b4b7c21)

- [x] Parallel fresh-context review of `a93b81b..HEAD` (#246/#248/#249/#250): security OK, correctness 3× P2, tests angle parent-verified (gpt-6.1-sol child timed out twice). Applied the two fixes worth doing now: `.agents/setup` ran `tailscale-install` twice (duplicate step removed), and `.agents/tailscale-up` could strand a written-but-never-applied drop-in if a run died before restarting — it now also restarts when the running daemon's `/proc/<MainPID>/environ` lacks `TS_ASSUME_NETWORK_UP_FOR_TEST=true`. `bash -n`, shellcheck (tailscale-up clean; setup SC2016 pre-existing), and a 6-case stubbed decision harness pass. Deferred: macOS-screenshot/NFD read fallback (deliberate, documented), committing a Tailscale harness/CI wiring, unicode-whitespace error wording.

# Execution Progress — orb tailscaled restart only when needed

**Branch:** `fix/tailscale-up-conditional-restart` (from `main` @ 11fd9e9)

- [x] `.agents/tailscale-up` rewrote the `amp-orb.conf` drop-in and restarted tailscaled on every wake, dropping a live tailnet connection. It now byte-compares the drop-in, writes it only when it differs, and restarts only when it changed or tailscaled is not active. `bash -n` and shellcheck pass; a stubbed two-run harness (macOS bash 3.2/BSD cmp and Debian bookworm bash 5.2/GNU cmp) confirms fresh, unchanged-running, unchanged-stopped, and stale-drop-in cases.

# Execution Progress — v1.7.1 publication with review fixes

**Branch:** `release/v1.7.1-publish` (from `main` @ 5b66d82)

- [x] v1.7.1 was merged in #239 but never tagged or published (npm latest stayed 1.7.0), so it ships now with the #246 fixes instead of skipping a version. CHANGELOG folds the Unreleased fixes into 1.7.1 dated 2026-10-10; README release banner and updating sections list them. No version, dependency, or peer-range changes.
- [ ] After merge: tag `v1.7.1` on main and publish the GitHub Release; `publish.yml` runs only on `release: published`.

# Execution Progress — review fixes (path rewrites, settings BOM, callback URL)

**Branch:** `fix/review-path-setup-callback` (from `main` @ a93b81b)

- [x] Grok-native read_file/search_replace/list_dir handed pi a relative path that pi rewrites before opening (leading `@` stripped, `~` expanded, Unicode spaces normalized, look-alike fallback for missing reads), escaping the workspace through symlinks. Tool paths are now `./`-anchored, non-ASCII whitespace is refused, and read_file requires the checked target to exist.
- [x] `bin/setup.js` treated a BOM-prefixed settings.json (readable by Pi) as corrupt and replaced it, overwriting the user's provider. It now strips a leading BOM like Pi.
- [x] The browser callback server threw `ERR_INVALID_URL` out of its request listener on a malformed request target, crashing pi; it now answers 404.
- [x] Regression tests fail on the old code; `npm test`, `npm run typecheck`, and both exact compatibility boundaries pass.

# Execution Progress — v1.7.1 release

**Branch:** `release/v1.7.1` (from `main` @ b6c7523)

- [x] PR #238 merged as `b6c7523`: dictation and talk transcripts were inserted before Pi's `showExtensionCustom` close restored the pre-overlay draft, erasing them. Handlers now await the overlay promise before inserting; TUI test mocks restore the draft like Pi and failed on the old code.
- [x] Version 1.7.1 in package.json and lockfile; CHANGELOG 1.7.1 Fixed entry; README release banner, compatibility, and updating sections. No dependency or peer-range changes.
- [ ] After merge: publish a GitHub Release tagged `v1.7.1` on main; `publish.yml` runs only on `release: published`.

# Execution Progress — v1.7.0 release with Pi 1.1 support

**Branch:** `feature/pi-1.1-release-1.7.0` (from `main` @ 5d60258)

- [x] Pi 1.1.0 review: release notes are additive for extensions (tool-render `durationMs`/`outputPad`, `agent_settled.aborted`, OSC 7501 status); the extension uses none of the changed surfaces. Packed candidate run passed (1095 tests, loader, CLI, typecheck).
- [x] Widened the 1.x peer interval to `>=1.0.0 <1.2.0`; `latest` and exact dev dependencies at 1.1.0; upper sentinel 1.2.0; policy test cases updated.
- [x] `npm audit fix` (lockfile only, dev tree): brace-expansion 5.0.9 -> 5.0.12, source-map-js 1.2.1 -> 1.2.2; `npm audit` reports 0 vulnerabilities. Supersedes Dependabot #236.
- [x] Version 1.7.0 in package.json and lockfile; CHANGELOG Unreleased dated as 1.7.0; README release banner, compatibility, and updating sections.
- [ ] After merge: publish a GitHub Release tagged `v1.7.0` on main; `publish.yml` runs only on `release: published`.

# Execution Progress — Grok voice

**Branch:** `feature/grok-voice` (from `main` @ 1aa4676)

## Completed

- [x] Researched evidence: Grok Build `xai-grok-voice` (streaming STT at `api.x.ai/v1/stt`, OAuth + API-key bearers accepted, Linux recorder walk, 20 MiB clip cap, 25-language catalog) and `@ai-sdk/xai` 5.0.20 (TTS `POST /v1/tts` JSON, batch STT `POST /v1/stt` multipart, voices eve/ara/rex/sal/leo).
- [x] Shared primitives: pinned TTS/STT routes, voice header contracts, `readBoundedResponseBytes` (shared streaming core with the text reader), generic `readBoundedWorkspaceFile` (image reader delegates with identical messages), session `audio/` output root.
- [x] `extensions/xai/voice/`: audio sniffing/WAV/silence, TTS client with byte verification and private storage, STT client and workspace-file transcription, system recorder walk, `/xai-voice` + Ctrl+Space/F8 dictation (TUI overlay, RPC select, session language, reset on session start/shutdown).
- [x] Opt-in `xai_text_to_speech` and `xai_transcribe_audio` tools in `/xai-tools`.
- [x] Tests: `tests/voice/*` (audio, speech, transcription, recorder incl. real subprocess, dictation), `tests/tools/custom-tools-voice.test.ts`, updated registration/routing/commands/custom-tools tables, loader smoke asserts tools/command/shortcuts.
- [x] `npm test` (69 files / 1004 tests + loader + CLI), `npm run typecheck`, coverage above all floors, pack and GitHub-mirror checks.
- [x] README, CHANGELOG (Unreleased), AGENTS.md, wire-protocol matrix.
- [x] Live voice (user request: "it will also be through oauth / there is also live voice"): live dictation is the default and streams to `wss://api.x.ai/v1/stt` with the OAuth bearer on the WebSocket handshake (Node's built-in WebSocket sends headers since undici 6.13), mirroring Grok Build's query, readiness, partial/final assembly, and `audio.done`; clip fallback on any stream failure; `/xai-voice clip` keeps audio local until Enter.
- [x] Independent review fixes: single recorder per trigger burst (slot claimed before awaits, generation guard on reset), second shortcut press stops dictation, wall-clock recorder cap, Kitty/modifyOtherKeys Ctrl+Space and F8 in the overlay with auto-repeat debounce, no insert after cancel or reset, RPC dialog dismissed via signal and RPC editor semantics documented, MP4/WebM sniffing limited to audio brands/doctype.

- [x] Talk-back voice chat (user request: "I want a feature for it to talk back to me ... through OAuth"): `/xai-talk` on `wss://api.x.ai/v1/realtime` with the OAuth bearer, following OpenClaw's OAuth-authenticated xAI realtime bridge; system audio player walk; non-retaining 24 kHz mic stream; half-duplex default, duplex barge-in with truncation, Space interrupt, captions, Enter inserts transcript, opt-in `context`.
- [x] Pi 1.0.4 review (PR #235 registry gate): 1.0.1–1.0.4 changelog needs no extension migration; packed candidate run passed (tests, loader, CLI, typecheck). `policy.latest`, exact dev dependencies, lockfile, policy test, README, and CHANGELOG moved to 1.0.4; peer range unchanged.
- [x] Voice chat duplicate captions (user report: "it sends the voice to text multiple copies"): xAI resends cumulative input-transcription snapshots per item (OpenClaw `realtime-voice-events.ts`), so user captions are keyed by `item_id` or speech turn and revised in place; duplicate assistant finals and late output from finished/cancelled responses are dropped. Regression test fails on the previous code.
- [x] Voice chat replies cut off at the end (user report): system players read stdin in whole blocks (SoX ~170 ms, aplay one period), holding a reply's last syllables until the next reply. Each finished reply that produced audio is followed by 400 ms of silence, counted in the half-duplex playback estimate; interrupted replies are not flushed. Verified the holdback and flush with a real ffmpeg pipe reader.
- [x] Voice chat slow on AirPods (user report): opening the headset microphone switches Bluetooth to the hands-free profile at a lower rate, and a player opened before that (SoX on macOS writes the device's original format) plays slowly. The startup probe player is released once the microphone is on and every reply gets a fresh player whose stdin is ended when the reply finishes, so it opens at the current rate and drains its last block at EOF (replacing the silence pad). README troubleshooting suggests the built-in microphone for full-quality headset output.
- [x] Voice chat still cut off early (user report, AirPods, right earbud only): audio arriving after `response.done` is now played (only cancelled replies, including a finished reply interrupted while playing, drop audio, and trailing audio no longer reopens the reply); a reply's player closes only after 300 ms without audio and 400 ms of trailing silence, since closing a Bluetooth stream can drop queued audio; half-duplex also mutes the microphone while a response is active. One-earbud mono playback is the headset's hands-free profile; README recommends the built-in microphone.
- [x] Voice chat breaking up / stopping mid-reply on AirPods and built-in speakers (user report): root cause was SoX, not the stream or Bluetooth. Node feeds child stdin through a UNIX socket; SoX sizes raw input with `st_mode & S_IFREG` (true for sockets) and macOS `fstat` on a socket reports only the currently buffered bytes, so a player spawned with audio already queued (every reply since the fresh-player change) played ~1.4 s and exited 0, and the next chunk respawned a player that did the same. `--ignore-length` on the SoX player fixes it. Measured live: xAI delivers reply audio 7–8× real time in ~2 s deltas with clean PCM; with the fix a scripted-mic `XaiTalkSession` run used one player per reply that lived for the full reply (38.4 s for 37.7 s of audio) instead of ~2 s. `ffplay` is unaffected. The earlier "cut off early" fixes were partly chasing this bug.
- [x] macOS temp-path test failures (branch `fix/macos-tmpdir-realpath`): `os.tmpdir()` is under `/var` -> `/private/var`, and `resolveNpmCli` and session output storage deliberately return real paths (symlink resolution and containment), so 3 `npm-command` and 2 `speech` tests failed locally. The two suites now realpath their temp roots; production and assertions unchanged. `npm test`, `npm run typecheck`, and `npm run compatibility:boundaries` (Pi 0.80.1 and 1.0.4) pass on macOS.
- [x] e2e runner suite (branch `feature/e2e-pi-rpc`): replaced the scaffolded `localhost:3000` placeholder with `tests/e2e/slash-commands.e2e.ts`, which drives a real `pi --mode rpc` process (isolated HOME, `--no-extensions -e extensions/xai-oauth.ts`, blank `XAI_API_KEY`) and asserts the four extension commands register, no xAI models leak in, and `/xai-usage`, `/xai-usage csv`, `/xai-tools`, `/xai-voice`, `/xai-talk` each fail with their credential-required notify. Offline, no agent steps. CLI path comes from the Pi package `bin` (0.80 `dist/cli.js`, 1.x `dist/bundle/cli.js`). `.e2e/`, `.cursor/`, `.mcp.json` excluded from the pack.
- [x] e2e in the exact-Pi boundary jobs (branch `feature/e2e-compat-matrix`): `run-compatibility-matrix.js` runs `npm run test:e2e` after `npm test` inside the packed workspace with `E2E_TELEMETRY_DISABLED=1`, so command execution is checked against real Pi 0.80.1 and 1.1.0, not just registration. Kept out of `npm test` because e2e needs Node ^22.22.3 or >=24.8 (Cursor Cloud pod is 22.14). `verify-compatibility.js pack` now requires `e2e.config.ts` in the tarball.
- [x] Module layout cleanup (branch `refactor/module-layout`, commit `cdcb824`): moved the leftover `payload-refactor/` and `responses-refactor/` modules plus `responses.ts`/`payload.ts` into `extensions/xai/responses/` (index.ts keeps `./xai/responses` imports), folded `catalog.ts` into `catalog/index.ts`, merged `tests/catalog-refactor` and `tests/responses-payload-refactor` into their domain suites, dropped one unused import, and refreshed the AGENTS/README trees. No behaviour change; `npm run typecheck` passed before the commit.
- [x] Voice UI dedupe + typed Pi seams (same branch): new `voice/tui.ts` holds the overlay, select-dialog, key, level-bar, elapsed-time, and editor-insert helpers that `dictation.ts` and `talk.ts` had copied; new `pi-host.ts` gives narrow structural views of Pi's UI/command context so voice code is typed behind a single registration cast. The entrypoint's event handlers now use Pi's own typed `pi.on` (present since 0.80.1). Typing exposed a bug: `ctx.model` is a live getter, so the before-agent-start switch warning named the replacement model twice; it now names the removed model (regression test in `tests/provider/registration.test.ts`, fails on the old code).
- [x] PR round (2026-11-27): squash-merged #285, #287, #286, #282, #284, and #283 into `main`. On contributor PR #283 (WebP/GIF transcoding) the maintainer pushed the review fixes: `inspectTranscodableImageBytes` checks WebP (`VP8 `/`VP8L`/`VP8X`, first `ANMF` frame) and GIF (logical screen plus first frame and its offset) headers against `MEDIA_MAX_SOURCE_PIXELS` and the declared type before Pi's main-thread `convertToPng`, and each converted image is fitted to an equal share of the budget. With that, 20 photo WebPs compact to 2.59 MiB instead of failing the input cap, and a 108 KiB file declaring 36 MP is rejected before decode instead of stalling the event loop for about 1.5 s. The parser's dimensions matched Photon on 8 real cwebp/img2webp/ffmpeg files. Known limits: a lone photo WebP still goes out as a ~1.75 MiB PNG, and a 12 MP decode still blocks for ~0.4–0.5 s.
- [x] Merged `main` into `refactor/module-layout` (`ec7db4c`): only `CHANGELOG.md` conflicted (one Fixed block; "no runtime changes" dropped as on main). The merged tree passed the CI policy-job steps locally (policy, `test:coverage` with 73 files / 1127 tests at 93.6/88.67/93.2/96.53, loader, CLI, typecheck, pack, GitHub mirror). `npm run compatibility:boundaries` passed on `f6bc646`: Pi 0.80.1 (1123 passed, 4 version- or git-gated skips) and Pi 1.5.2 (1126 passed, 1 skip), with e2e 7/7 and typecheck at both.
- [x] Required checks and auto-merge (2026-11-27, user request): the repo now allows auto-merge, and a new ruleset `main: required CI` (id 28277931, default branch, no bypass actors, not strict) requires GitHub Actions checks (integration 15368). It first listed `policy` plus the two versioned matrix jobs, so the next Pi boundary move would have left PRs waiting for checks that never report. Branch `ci/pi-compatibility-summary` adds a `Pi compatibility` summary job (`needs: compatibility`, `if: always()`, fails unless the matrix result is `success`, `permissions: {}`). After it merges, the ruleset requires only `policy` and `Pi compatibility`. The older empty ruleset "rule" (deletion, non-fast-forward, update; no target branches) is untouched.
- [x] Clear 402 message (branch `fix/explain-402`, 2026-12-22, user request): `safeXaiTransportErrorMessage` adds fixed per-route guidance for status 402, and `xai_multi_agent` points to `xai_deep_research`. Live one-word probes with a subscription login: `api.x.ai` refused `grok-4.7` with 402, the session proxy accepted `grok-4.7` (with and without web/X search) and `grok-4.6`, and refused `grok-4.20-multi-agent-0309` with the same 402 body. Built-in `xai` chat errors come from Pi and are only documented in the README.

## Notes

- Local npm 10.9.4 crashes in arborist (`edgesOut`) during the packed boundary install; run boundaries with CI's npm 11.6.2 via `npm_execpath`.
- npm 11.6.2 on macOS prunes `@emnapi/core` and `@emnapi/runtime` from the lockfile (even with `--package-lock-only`), but its own `npm ci` on Linux and macOS then reports them missing. Before pushing a lockfile, run `npx npm@11.6.2 ci --strict-peer-deps --dry-run`; if it fails, update main's lock lock-only with a newer npm and re-check.
- Live microphone capture and live xAI voice requests were not exercised (no audio device or credentials in the container).

## Follow-ups

- Optional voice-chat tools that hand requests to the Pi agent and speak its results.
- Optional read-aloud of assistant replies via TTS plus a local audio player.
