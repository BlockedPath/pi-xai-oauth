# AGENTS.md — AI Agent Operations Manual for pi-xai-oauth

> **For AI coding agents only.** Keep this file machine-readable and concise. Human-facing docs live in README.md.

## Project Overview

pi-xai-oauth is a pi-package that registers the optional xAI OAuth provider (`xai-auth`) and the authenticated account's OAuth-visible Grok model catalog, including Grok 4.7 when entitled, with Grok 4.6 retained as the curated offline fallback. Opt-in network tools and `/xai-usage` also work with Pi's built-in `xai` SuperGrok/X Premium chat provider; setup seeds `defaultProvider: xai` only when unset and never overwrites an existing provider choice.

Core flow: `bin/setup.js` → `pi install` → bounded catalog selection in `extensions/xai/catalog/` → provider registration in `extensions/xai-oauth.ts` → browser PKCE or bounded device authorization in `extensions/xai/oauth.ts` / `extensions/xai/device-auth.ts` → pinned browser OIDC/JWKS validation in `extensions/xai/oidc.ts` → streaming via xAI API helpers in `extensions/xai/responses/`; explicit revision-pinned subscription usage lives in `extensions/xai/usage.ts`; Grok voice dictation and the opt-in TTS/STT tools live in `extensions/xai/voice/`.

## Start here

1. Read this file and [README.md](README.md#development). Run `git status --short --branch` before edits. Use the existing task branch or create a feature branch from the intended base. Preserve unrelated changes.
2. Check `.scaffold/plan.md` and the latest progress entry against the current task and branch. Historical notes do not grant permission to publish, merge or access live accounts.
3. Read `extensions/xai-oauth.ts`, the affected domain and `bin/setup.js`. This is one npm package with a Pi extension and CLI. There is no app server to start.
4. Follow the checked-in npm lockfile and [CI toolchain](.github/workflows/ci.yml). Install development dependencies with `npm ci --strict-peer-deps` in a fresh checkout. `npm run setup` installs the published package into Pi and can change user settings. Use `node bin/setup.js --help` for inspection.

## Choose the smallest relevant check

- Run `npm run test:unit -- <path>` on a suite below. For example, `npm run test:unit -- tests/usage/csv.test.ts tests/usage/csv-command.test.ts` covers CSV formatting and command output without the e2e runner. Use `npm test` for policy, Vitest, real loader and CLI checks, plus `npm run typecheck` for strict TypeScript. See [development commands](README.md#development) for coverage and individual checks.
- If installed, use the e2e skill for RPC integration work or runner failures. For Pi command integration, run `E2E_TELEMETRY_DISABLED=1 npm run test:e2e`. Use the tools-only fixture in `tests/e2e/pi-rpc.ts` and the example in `tests/e2e/slash-commands.e2e.ts`. Keep this separate from unit tests. No browser engine, agent login, real credentials or model calls are needed.
- For peer or package changes, run `npm run compatibility:check` and `npm run compatibility:boundaries`. See [candidate review](CONTRIBUTING.md#pi-compatibility-and-release-changes) before widening support.
- Run `bash scripts/check.sh` before opening a PR. It installs when needed, then runs the CI `policy` checks that don't depend on new Pi releases, plus the offline RPC suite. Cloud sessions run it from a Stop hook. Keep it in step with `.github/workflows/ci.yml`.
- Live login, subscription calls and microphone or speaker tests require explicit scope and a suitable environment. Use isolated fixtures by default.

## Architecture & Boundaries (MUST / MUST NOT)

**MUST:**

- Register providers via `pi.registerProvider("xai-auth", { ... })`
- Keep browser PKCE S256 with local callback server as the first/default login method
- Offer device authorization through pi's native selector/device-code callbacks for remote/headless human login
- Pin the device and token endpoints; wait before polling; honor interval plus cumulative slow-down; bound expiry; propagate cancellation
- Require matching state for every HTTP or pasted browser authorization callback before token exchange
- Validate retained fresh-login ID tokens against pinned first-party discovery/JWKS, ES256, issuer, audience, expiry, and nonce
- Respect per-model/catalog reasoning levels; Grok 4.7 supports low / medium / high / xhigh, maps Pi minimal to low, defaults to high, and cannot disable reasoning
- Reuse `~/.grok/auth.json` when possible without deleting or revoking it
- Fetch OAuth-visible models only from the pinned authenticated CLI proxy `/models-v2` endpoint
- Treat successful catalog responses as exact entitlement state; additions appear and removals disappear
- Keep the normalized token-free catalog cache atomic and apply the documented TTL/stale/fallback policy
- Preserve known model metadata and compatibility behavior without inventing unentitled model families; known aliases and independently verified OAuth request slugs may be advertised only while their entitlement source is present at registration/runtime (cache stays exact)
- Keep both Pi peers aligned to the checked-in bounded range in `compatibility/pi-versions.json`
- Use Pi 0.86's native context normalizer for the Responses delegate when available; preserve transcript system/tool deltas, and keep legacy top-level prompt/tools unchanged on older Pi
- Preserve explicit unsupported-version exclusions when widening Pi support; Pi 0.85.0 stays excluded, and strict-resolution negative fixtures must cover the lower sentinel, excluded releases, and the upper sentinel
- Keep npmjs `pi-xai-oauth` canonical and publish GitHub Packages only as the exact scoped mirror `@blockedpath/pi-xai-oauth`; setup must treat both names as aliases and prevent duplicate registration
- Install/report exact Pi matrix versions from a clean packed package; never reuse the repository lockfile for boundary jobs
- Keep the `policy` and `Pi compatibility` job names in `.github/workflows/ci.yml` unchanged: they are the checks the GitHub ruleset `main: required CI` requires from GitHub Actions. Keep `Pi compatibility` on `if: always()` and failing unless the whole matrix succeeded, and never make the versioned `Pi X.Y.Z compatibility` matrix jobs required, since their names change with `compatibility/pi-versions.json`
- Keep `tests/`, its fixtures, `vitest.config.mts`, `e2e.config.ts`, and `tsconfig.json` inside the packed tarball; `scripts/run-compatibility-matrix.js` extracts the pack and runs `npm test`, `npm run test:e2e` (telemetry disabled), and `npm run typecheck` inside it, so excluding them silently breaks both exact-Pi boundary jobs
- Keep normal Pi dev dependencies exact at the policy's latest tested release and review candidate releases before widening support
- Resolve `x-userid` transiently from the pinned authenticated CLI-proxy `/user` endpoint before any billing request
- Keep `/xai-usage csv` copyable and limited to normalized fields. Never write a file or enable status as a side effect.
- Keep `/xai-usage` explicit, and keep its optional status off by default, session-scoped, bounded, and inactive outside xAI models
- Stream direct Responses calls (`createXaiResponse`) and return the final event's response through `extensions/xai/responses/event-stream.ts`: Pi's HTTP idle timeout ends a request that receives no bytes for 5 minutes, whatever deadline this package sets
- Send Grok voice audio and text only to the pinned `wss://api.x.ai/v1/stt`, `https://api.x.ai/v1/stt`, and `https://api.x.ai/v1/tts` routes with the OAuth (or built-in `xai` API-key) bearer; keep dictation audio in memory, stream it only in explicitly started live mode, upload clip-mode audio only after the user chooses to transcribe, never upload silent clips, and check credentials before opening the microphone
- Keep `/xai-talk` on the pinned `wss://api.x.ai/v1/realtime` route with the bearer only on the handshake; stream microphone audio without retaining it, default to half-duplex, expose no tools to the voice model, and send Pi session text only on the explicit `context` opt-in
- Spawn microphone recorders and audio players only from the fixed per-platform candidate lists with `shell: false`, bounded capture, and guaranteed kill on stop, cancel, reset, and process exit
- Check every WebP/GIF inline image with `inspectTranscodableImageBytes` (`extensions/xai/media/image-info.ts`) before calling Pi's `convertToPng`, which decodes on the main thread: the leading bytes must match the declared type, and the container and first-frame dimensions must fit `MEDIA_MAX_SOURCE_PIXELS`. Fit each converted image to an equal share of the inline transport budget
- Keep local inline-image errors as fixed `xAI inline image payload …` strings that match `SAFE_INLINE_IMAGE_ERROR_PATTERN` in `extensions/xai/responses/assistant-stream.ts`, so they reach the user unmasked; never put payload, path, or upstream text in them

**MUST NOT:**

- Hardcode API keys (use OAuth only)
- Accept raw authorization codes or callbacks with missing/mismatched state
- Trust arbitrary `*.x.ai` discovery, device, token, verification, or JWKS endpoints
- Log or reflect authorization codes, opaque device codes, tokens, PKCE verifiers, state, nonce, device/token response bodies, or authenticated request headers
- Cache raw `/models-v2` responses, credentials, identity fields, endpoint URLs, or known API-key-only models
- Persist, cache, log, or display `/user` identity, authenticated usage headers, or raw authenticated usage bodies
- Write dictation audio to disk, auto-submit a transcript, accept remote or out-of-workspace audio files, or identify audio by file extension instead of leading bytes
- Send `/billing?format=credits` when the transient authenticated `/user` lookup is missing, malformed, cancelled, oversized, redirected, or unsuccessful
- Trust catalog-provided endpoints or route non-Responses models through the OAuth provider
- Delete or revoke existing user credentials during validation
- Modify core pi-coding-agent internals
- Touch unrelated extensions or skills
- Skip error handling on OAuth refresh

## Working examples

Paths in the middle column are relative to `extensions/xai/` unless marked as root. See the [full project tree](README.md#project-structure).

| Task | Implementation | Start with |
| --- | --- | --- |
| Install defaults or generate guidance | root `bin/setup.js` | `tests/setup/settings.test.ts`, `tests/setup/scaffold.test.ts` |
| Change a login flow | `oauth.ts`, `device-auth.ts`, `oidc.ts` | `tests/oauth/browser-login.test.ts`, `tests/oauth/device-polling.test.ts`, `tests/oauth/oidc.test.ts` |
| Refresh entitlements or handle model changes | `catalog/index.ts`, `models.ts`, root `extensions/xai-oauth.ts` | `tests/fixtures/models-v2/`, `tests/provider/catalog-lifecycle.test.ts`, `tests/catalog/reasoning-parity.test.ts` |
| Change Responses payloads or routing | `responses/payload.ts`, `responses/index.ts`, `routing.ts`, `wire.ts` | `tests/responses/payload.test.ts`, `tests/responses/routing.test.ts`, `tests/responses/reasoning-replay.test.ts` |
| Change inline media or downloads | `responses/vision-input.ts`, `media/image-info.ts`, `video-download.ts` | `tests/images/compaction.test.ts`, `tests/responses/images.test.ts`, `tests/videos/video-download.test.ts` |
| Change a tool or its opt-in | `tools/commands.ts`, `tools/model-scope.ts`, `tools/custom-tools.ts` | `tests/tools/commands.test.ts`, `tests/tools/model-scope.test.ts` |
| Change usage CSV | `usage.ts` | `tests/usage/csv.test.ts`, `tests/usage/csv-command.test.ts` |
| Change voice controls | `voice/tui.ts`, `voice/dictation.ts`, `voice/talk.ts` | `tests/voice/dictation.test.ts`, `tests/voice/talk.test.ts` |
| Change package contents | root `.npmignore`, `scripts/verify-compatibility.js` | `tests/compatibility/pack-verifier.test.ts` |

## Style & Quality Rules

- Use TypeScript strict mode
- Prefer Pi's own types where they exist at the minimum supported Pi (e.g. `pi.on` handlers get `ExtensionContext`); otherwise type against `extensions/xai/pi-host.ts` views and keep any cast at the registration boundary
- This repository runs no formatter or linter; `npm run typecheck` is the static gate. `.pi-lens.json` disables pi-lens format/autofix mutations because its defaults reflow files to a narrower width than the checked-in style, which buries real changes in unrelated churn. Do not commit whole-file reformatting, and do not adopt a formatter as a drive-by change
- Prefer async/await for OAuth and API calls
- Add JSDoc for all exported functions
- Keep OAuth callback server minimal and secure
- Keep raw browser authorization codes rejected; direct users to device login or a complete matching-state redirect URL
- Never log OAuth codes, opaque device codes, tokens, device/token response bodies, verifiers, state, nonce, catalog request headers, or raw authenticated catalog bodies
- Never retain a device-flow ID token without a device-specific validation policy; browser ID tokens keep nonce-bound OIDC validation
- Keep caller/model reserved headers scrubbed before appending the route-specific contract; never reflect raw transport error bodies
- Reject malformed, hidden, unsupported-backend, secret-bearing, and known API-key-only catalog entries
- Keep startup catalog network behavior bounded and use pi's credential lock for expired stored-token refresh
- Keep usage redirects, timeouts, response bytes, JSON complexity, history counts, and numeric ranges bounded; redact every usage error
- Clear optional usage status on model, provider, account, and session changes, and never refresh it for non-xAI models
- Keep compatibility policy/registry/pack/resolver verification in plain Node; behavior tests use focused Vitest suites
- Isolate fetch, timers, environment, temporary HOME and USERPROFILE/filesystem, module state, runtime models, credentials, and active-tool registries per test
- Keep real callback tests sequential with real timers and guaranteed listener cleanup
- Use strict peer resolution for supported versions; `--force` is allowed only in isolated negative fixtures that assert npm peer warnings

## Safety Gates

- Before any file edit: run `git status` and confirm on correct branch
- Before committing: ensure `npm test`, `npm run typecheck`, and both exact compatibility boundaries pass
- For multi-agent work: always use the subagent tool with explicit parallel or chain mode
- External state lives in `.scaffold/` — update progress.md after every major step

## Multi-Agent Workflow (Preferred)

When complex work is needed:

1. Use `subagent` in PARALLEL mode for research + planning
2. Delegate to specialized agents (researcher, planner, reviewer, worker)
3. Save outputs to `.scaffold/` files
4. Review with `reviewer` agent before implementation

## Handoff and cloud workspaces

- Keep task steps and owners in `.scaffold/plan.md`, boundaries in `.scaffold/constraints.md`, results and next actions in `.scaffold/progress.md` and handoff context in `.scaffold/context.md`. Label superseded work as historical.
- In Cursor Cloud, verify `node --version`, `npm --version` and installed dependencies before relying on a preconfigured workspace. Use the CI Node line for the full suite.
- Keep temporary demo scripts that import dependencies inside the repo root for module resolution. Remove only your own temporary files.
- Update this file when architecture, commands or rules change.
