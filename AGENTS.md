# AGENTS.md — AI Agent Operations Manual for pi-xai-oauth

> **For AI coding agents only.** Keep this file machine-readable and concise. Human-facing docs live in README.md.

## Project Overview

pi-xai-oauth is a pi-package that registers the optional xAI OAuth provider (`xai-auth`) and the authenticated account's OAuth-visible Grok model catalog, including Grok 4.7 when entitled, with Grok 4.6 retained as the curated offline fallback. Opt-in network tools and `/xai-usage` also work with Pi's built-in `xai` SuperGrok/X Premium chat provider; setup seeds `defaultProvider: xai` only when unset and never overwrites an existing provider choice.

Core flow: `bin/setup.js` → `pi install` → bounded catalog selection in `extensions/xai/catalog/` → provider registration in `extensions/xai-oauth.ts` → browser PKCE or bounded device authorization in `extensions/xai/oauth.ts` / `extensions/xai/device-auth.ts` → pinned browser OIDC/JWKS validation in `extensions/xai/oidc.ts` → streaming via xAI API helpers in `extensions/xai/responses/`; explicit revision-pinned subscription usage lives in `extensions/xai/usage.ts`; Grok voice dictation and the opt-in TTS/STT tools live in `extensions/xai/voice/`.

## Key Commands (Exact, Copy-Paste Ready)

- Install / setup: `node bin/setup.js` or `npm run setup`
- Install as pi extension: `pi install npm:pi-xai-oauth`
- Explicit usage CSV export in Pi TUI/RPC: `/xai-usage csv` (normalized fields only, copyable output, no automatic file writes or status opt-in)
- Grok voice dictation in Pi TUI/RPC: `/xai-voice [language|auto] [live|clip]`, Ctrl+Space, or F8 (needs a system recorder, a real microphone, and xAI OAuth; not runnable headless)
- Grok voice chat in Pi TUI/RPC: `/xai-talk [eve|ara|rex|sal|leo] [duplex] [context]` (needs a recorder, an audio player, speakers or headphones, and xAI OAuth; not runnable headless)
- Full policy/unit/loader/CLI gate: `npm test`
- Focused Vitest suite: `npm run test:unit -- tests/oauth/browser-login.test.ts`
- V8 coverage: `npm run test:coverage`
- Real Pi RPC e2e suite: `npm run test:e2e` (spawns `pi --mode rpc` with only this extension in an isolated HOME; offline, no credentials, no model calls; needs Node ^22.22.3 or >=24.8, so it stays out of `npm test` and runs in the exact-version boundary jobs instead)
- Real Pi loader smoke: `npm run test:loader`
- Real Pi version and isolated update-dispatch smoke: `npm run test:cli`
- Run TypeScript: `npm run typecheck` (production, tests, fixtures, config)
- Verify Pi policy/package metadata: `npm run compatibility:check`
- Verify exact packed Pi boundaries: `npm run compatibility:boundaries`
- Verify the scoped GitHub Packages mirror: `node scripts/verify-github-package.js`
- Evaluate an unadvertised Pi candidate: `node scripts/run-compatibility-matrix.js X.Y.Z --candidate`
- Git: Always work on feature branches and confirm the active branch before edits.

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
- Keep `/xai-usage` explicit, and keep its optional status off by default, session-scoped, bounded, and inactive outside xAI models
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

## File Structure & Wayfinding

```
pi-xai-oauth/
├── bin/
│   └── setup.js          # Installer + settings seeder (native xai default when unset)
├── extensions/
│   ├── xai-oauth.ts      # Thin entrypoint: provider registration + tool orchestration
│   └── xai/              # Focused implementation modules
│       ├── catalog/      # Authenticated catalog selection (index.ts), codec, atomic token-free cache
│       ├── constants.ts  # URLs, defaults, OAuth/catalog constants
│       ├── models.ts     # Curated fallback/known metadata + compatibility helpers
│       ├── oauth.ts      # Browser/device selection, PKCE login, refresh, callback helpers
│       ├── oauth-http.ts # Bounded pinned browser OAuth JSON transport
│       ├── device-auth.ts # Pinned device initiation + bounded cancellable polling
│       ├── oidc.ts       # Pinned browser discovery/JWKS + ID-token validation
│       ├── auth.ts       # Credential reuse + token resolution helpers
│       ├── abort.ts      # Shared AbortSignal and timeout helpers
│       ├── bounded-body.ts # Deadline- and size-bounded response reads
│       ├── text.ts       # Responses text and safe error/status extraction
│       ├── pi-host.ts    # Narrow structural views of Pi host surfaces (valid across the peer range)
│       ├── responses/    # xAI request/stream helpers (index.ts), payload + vision-input normalization, stream/redirect mechanics
│       ├── routing.ts    # Credential-aware Responses/Images endpoint routing
│       ├── wire.ts       # Route-aware headers, scrubbing, identity, safe errors
│       ├── images.ts     # Image-input normalization + inline transport budgets
│       ├── image-edit.ts # Bounded pinned image-edit orchestration
│       ├── image-to-video.ts # Image-to-video create/poll orchestration
│       ├── video-download.ts # DNS/IP-pinned MP4 download
│       ├── vision-routing.ts # Opt-in vision routing for text-only entitlements
│       ├── media/        # Reusable strict media/path/compression/storage primitives
│       ├── usage.ts      # Explicit bounded identity-first subscription usage command/status
│       ├── voice/        # /xai-voice dictation, /xai-talk, shared overlay/editor helpers (tui.ts), recorder walk, pinned TTS/STT clients, audio sniffing
│       └── tools/        # Custom xAI tools + collision-free Grok-native adapters
├── compatibility/
│   ├── pi-versions.json # Peer range plus exact minimum/latest matrix policy
│   └── grok-build-wire-protocol.md # Pinned xAI route/header review procedure
├── tests/                    # Focused typed Vitest domain suites + isolated fixtures
│   └── e2e/                  # e2e runner suites (*.e2e.ts) over a real Pi RPC session
├── e2e.config.ts             # e2e runner config (tools-only target; agent model unused by current suites)
├── vitest.config.mts         # Node isolation and measured V8 coverage floors
├── scripts/
│   ├── verify-extension-loader.mjs # Small real Pi loader smoke
│   ├── verify-pi-cli.mjs # Real version + isolated self/extension update dispatch
│   ├── verify-compatibility.js # Policy/range/registry/pack/unsupported-peer checks
│   ├── prepare-github-package.js # Exact scoped mirror staging for GitHub Packages
│   ├── verify-github-package.js # Mirror name/registry/version/setup parity gate
│   └── run-compatibility-matrix.js # Clean packed exact-version test/e2e/typecheck runner
├── .github/workflows/
│   └── ci.yml           # PR/main policy, exact Pi boundary matrix, stable `Pi compatibility` summary check
├── package.json
├── tsconfig.json
├── .pi-lens.json         # Disables agent formatter/autofix mutations (no repo formatter)
├── README.md
├── AGENTS.md             # This file
└── .scaffold/            # Persistent agent state (auto-generated on init)
    ├── plan.md
    ├── constraints.md
    ├── progress.md
    ├── context.md
    └── (custom overrides here)
```

Start any task by reading:

1. `extensions/xai-oauth.ts` (provider entrypoint)
2. Relevant `extensions/xai/` domain module for the task
3. `bin/setup.js`
4. This AGENTS.md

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

## Persistent State (Use These Files)

- `.scaffold/plan.md` — Current implementation plan with steps and owners
- `.scaffold/constraints.md` — Hard rules and boundaries
- `.scaffold/progress.md` — What has been done + next actions
- `.scaffold/context.md` — Shared context for handoff between agents

## Next Steps When Starting Fresh

1. Read this AGENTS.md + README.md
2. Run `git checkout -b feature/your-task`
3. Check `.scaffold/plan.md` for current work
4. Use parallel subagents for heavy lifting

This file should be updated whenever architecture, commands, or rules change.

## Cursor Cloud specific instructions

This repo is a **pi extension package (a library/CLI), not a standalone server**. There is nothing to "boot" — dependency install happens automatically via the startup update script (`npm ci`). Node engine note: the pi peer deps request Node `>=22.19.0` and the pod ships `22.14.0`, so `npm ci` prints `EBADENGINE` warnings; these are non-blocking — typecheck, tests, and extension load all pass.

- Build / typecheck gate: `npm run typecheck` (`tsc --noEmit`). There is **no separate lint tool** configured; typecheck is the static gate.
- Tests: `npm test` runs compatibility policy, focused Vitest regressions, the real Pi loader, and isolated CLI version/update-dispatch checks. Use `npm run test:coverage` for V8 output and `npm run test:unit -- <path> -t <name>` for focus.
- Running the "app": full end-to-end use (`pi`, `/login xai` and/or `/login xai-auth`, live Grok streaming) needs the external `pi` CLI, an interactive browser OAuth flow, and a real xAI/Grok account, so it is **not runnable headless** here. Offline behavior lives in focused `tests/` suites with isolated fixtures; `npm run test:loader` exercises the real Pi loader without live xAI access. Catalog fixtures live under `tests/fixtures/models-v2/`.
- Any temporary demo script that imports deps must live inside the repo root (so it resolves `node_modules`), not `/tmp`.
