# pi-xai-oauth

[![CodeRabbit Pull Request Reviews](https://img.shields.io/coderabbit/prs/github/BlockedPath/pi-xai-oauth?utm_source=oss&utm_medium=github&utm_campaign=BlockedPath%2Fpi-xai-oauth&labelColor=171717&color=FF570A&link=https%3A%2F%2Fcoderabbit.ai&label=CodeRabbit+Reviews)](https://coderabbit.ai)
[![npm version](https://img.shields.io/npm/v/pi-xai-oauth)](https://www.npmjs.com/package/pi-xai-oauth)
[![npm downloads](https://img.shields.io/npm/dm/pi-xai-oauth)](https://www.npmjs.com/package/pi-xai-oauth)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![GitHub stars](https://img.shields.io/github/stars/BlockedPath/pi-xai-oauth?style=social)](https://github.com/BlockedPath/pi-xai-oauth/stargazers)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](https://github.com/BlockedPath/pi-xai-oauth/pulls)
[![TypeScript](https://img.shields.io/badge/TypeScript-Ready-blue)](https://www.typescriptlang.org/)
[![pi compatible](https://img.shields.io/badge/pi-Compatible-blueviolet)](https://pi.dev)

**xAI (Grok) OAuth provider for pi** — now with **Grok 4.7** catalog support, reasoning, long context, and custom xAI tools.

```bash
npx pi-xai-oauth
```

## ✨ New: Grok 4.7

| | |
| --- | --- |
| **Model ID** | `grok-4.7` |
| **Role** | xAI flagship for coding, agentic tasks, and knowledge work |
| **Context** | 500K tokens |
| **Input** | text + image |
| **Reasoning** | `low` / `medium` / `high` / `xhigh` (defaults to **high**; cannot be disabled) |
| **Pricing** | Below 200K prompt tokens: $2 / $6 per 1M input/output · $0.50 cache read |

Available through `xai-auth` when your authenticated `/models-v2` catalog returns it. Existing selections and the Grok 4.6 setup/offline default are unchanged; public API availability alone does not establish OAuth entitlement. Run `/login xai-auth` to force an account-bound catalog refresh; `/reload` respects the 15-minute cache TTL.

```bash
pi --provider xai-auth --model grok-4.7 "Ship this feature end-to-end"
pi --provider xai-auth --model grok-4.7:high "Review this architecture for failure modes"
pi --provider xai-auth --model grok-4.7:xhigh "Deep multi-step design review"
pi --provider xai-auth --model grok-4.7:low "Quick status check"
```

Low reasoning is a latency trade-off, **not** the separately priced **Grok 4.7 Fast** service, which xAI restricts to Cursor and Grok Build. This package does not invent a Fast model alias or route `grok-4.7` requests to Fast. When your authenticated Grok Build catalog itself lists `grok-4.7-build-fast` (named "Grok 4.7 Fast"), it is advertised with verified Fast metadata. See [Grok 4.7 source notes](#grok-47-source-notes) and [Grok 4.7 Fast source notes](#grok-47-fast-source-notes) for pricing and capability limits.

This package adds xAI's **account-specific OAuth model catalog** to pi, with **Grok 4.6** as the offline fallback/default, proper OAuth login, automatic token refresh, and a suite of custom xAI tools (`xai_generate_text`, `web_search`, `xai_x_search`, etc.). The normalized cache remains exact; registration may additionally expose narrowly verified compatibility routes such as Grok 4.3 and Composer only while their required authenticated entitlement source is present. Entitled accounts that still receive `grok-4.5` keep that model as a first-class catalog entry.

> **Latest release:** `pi-xai-oauth` **1.7.4** adds Pi 1.5, 1.6, and 1.7 support. It also fixes refreshed xAI catalogs being ignored by hosts that share one provider registry (such as PI WEB), WebP and GIF image inputs failing locally, inline-image errors being masked, and the removed-model switch warning naming the wrong model. 1.7.3 added Pi 1.3 and 1.4 support. 1.7.2 added Pi 1.2 support and added repository-only Amp orb Tailscale scripts. 1.7.1 keeps the Grok-native `read_file`, `search_replace`, and `list_dir` tools inside the workspace, stops setup from overwriting a `settings.json` saved with a UTF-8 byte order mark, stops a malformed request to the login callback port from crashing Pi, and fixes `/xai-voice` dictation and `/xai-talk` transcripts not reaching the prompt in Pi's TUI. 1.7.0 added Grok voice over xAI OAuth (live `/xai-voice` dictation, `/xai-talk` voice chat, and opt-in `xai_text_to_speech` and `xai_transcribe_audio` tools), verified Grok 4.7 Fast metadata for entitled Grok Build catalogs, and Pi 1.1 compatibility. Grok 4.6 remains the setup/offline default. The canonical `pi-xai-oauth` package on npmjs and scoped `@blockedpath/pi-xai-oauth` mirror on GitHub Packages come from the same validated GitHub Release. Setup treats both names as one extension and removes duplicate aliases before registration. Existing npmjs installs should run `pi update npm:pi-xai-oauth`; GitHub Packages installs should run `pi update npm:@blockedpath/pi-xai-oauth`.
>
> **Compatibility:** 1.7.4 supports aligned `@earendil-works/pi-ai` and `@earendil-works/pi-coding-agent` versions `>=0.80.1 <0.85.0 || >=0.85.1 <0.88.0 || >=1.0.0 <1.8.0`, with exact tested boundaries at 0.80.1 and 1.7.0. Pi 0.85.0 remains explicitly excluded and unreviewed 0.99 releases stay unsupported; see [Pi Compatibility](#pi-compatibility).

See [CHANGELOG.md](CHANGELOG.md) for the complete version-by-version feature and fix history.

---

## Table of Contents

- [✨ New: Grok 4.7](#-new-grok-47)
- [Features](#features)
- [Package Scope](#package-scope)
- [Changelog](CHANGELOG.md)
- [How It Works](#how-it-works)
- [Installation](#installation)
- [Pi Compatibility](#pi-compatibility)
- [Authentication](#authentication)
- [Usage](#usage)
  - [Subscription usage (unofficial)](#subscription-usage-unofficial)
  - [Grok voice dictation](#grok-voice-dictation)
  - [Talk with Grok (voice chat)](#talk-with-grok-voice-chat)
  - [Switching Models](#switching-models)
  - [Reasoning / Thinking Levels](#reasoning--thinking-levels)
- [Custom Tools](#custom-tools)
- [Quick Reference](#quick-reference)
- [Troubleshooting](#troubleshooting)
- [Updating](#updating)
- [Uninstalling](#uninstalling)
- [Agent Scaffolding](#agent-scaffolding)
- [Development](#development)
- [Contributing](#contributing)

---

## Features

- **Real OAuth login** — authenticates through xAI's official OAuth endpoint (same flow as the Grok CLI)
- **Browser or device login** — browser authorization-code + PKCE stays the desktop default, with native device authorization for SSH, WSL, containers, and remote/headless sessions
- **Automatic browser open** — browser login opens your default browser automatically and retains the matching-state full-redirect paste fallback
- **Token refresh** — refresh tokens are stored and rotated automatically before expiry
- **Reuses existing credentials** — auto-detects `~/.grok/auth.json` from the official Grok CLI
- **Grok 4.7 when entitled** — current flagship metadata, 500K context, text+image input, and `low` / `medium` / `high` / `xhigh` reasoning; authenticated capabilities remain authoritative
- **Grok 4.6 (default)** — retained setup/offline fallback for coding, agentic tasks, and knowledge work; 500K context, text+image input, high reasoning by default, with optional `xhigh`
- **Grok 4.6 fast mode** — same model with `low` reasoning effort (`/thinking low` or `grok-4.6:low`); not a separate model ID
- **Grok 4.5 still supported** — remains a first-class entitled catalog model when `/models-v2` returns it
- **Grok 4.3 OAuth compatibility** — advertises the independently verified `grok-4.3` request route only when `grok-4.5` is entitled, retaining authenticated input evidence and conservative limits
- **Authenticated model catalog** — fetches the OAuth-visible `/models-v2` list from the official CLI proxy, so additions and removals track the signed-in account
- **Grok voice over OAuth** — Grok Build–style live dictation with `/xai-voice`, Ctrl+Space, or F8 streams your microphone to Grok speech-to-text with your xAI OAuth login, shows words as you speak, and inserts the text into Pi's editor; opt-in `xai_text_to_speech` and `xai_transcribe_audio` tools cover Grok voices and audio files
- **Talk with Grok** — `/xai-talk` opens a spoken conversation with Grok's realtime voice over your xAI OAuth login: you speak, Grok answers out loud, with live captions and an optional transcript
- **Explicit subscription usage** — `/xai-usage` performs a bounded, identity-first lookup against the revision-pinned unofficial Grok billing surface without retaining account identity
- **Coding models when entitled** — directly advertised Grok Build variants track the account catalog; the Composer compatibility alias appears only while its verified `grok-4.5` entitlement source is present
- **Reasoning support** — parses supplied reasoning capability and thinking levels while preserving known model compatibility
- **Bounded last-known-good cache** — avoids routine startup delay and falls back safely when discovery is offline or unavailable
- **Custom xAI tools** — generate text, web search, X/Twitter search, multi-agent research, code analysis
- **Credential-aware Responses routing** — OAuth/session traffic uses the official `https://cli-chat-proxy.grok.com/v1` endpoint; built-in `xai` API-key tool traffic uses the public `api.x.ai` Responses endpoint
- **Revision-pinned wire contract** — route-specific headers, truthful package identity, protected request metadata, redirect rejection, and the upstream Grok Build review procedure are documented without impersonating the official client

---

## Package Scope

`pi-xai-oauth` owns the xAI-specific integration needed to use entitled Grok models through pi: authentication and credentials, account-specific catalogs, transport and payload behavior, Grok-native compatibility adapters, opt-in network tools, and media integrations. It intentionally does not provide generic `/goal` or `/plan` commands, autonomous continuation, a runtime plan-file protocol, generic task/subagent orchestration, or plan-mode write restriction. See [ADR 0001](docs/decisions/0001-goal-plan-package-scope.md) for the decision and alternatives.

Pi 0.82 constrained JSON-schema sampling remains disabled for package custom tools because public xAI strict-tool documentation has not been verified for the separate OAuth CLI Responses proxy. [ADR 0002](docs/decisions/0002-xai-oauth-constrained-sampling.md) records the first-party evidence, bounded live probe, safe Pi fallback, and no-runtime-flag decision.

Tool hiding, active-tool filtering, and shell-command filtering are workflow controls, not an enforced read-only boundary. Pi and its extensions run with the user's permissions; strong isolation requires an external sandbox, container, or VM that constrains every tool and extension involved.

The optional [`--scaffold`](#agent-scaffolding) command is separate: it performs one-time generation of `AGENTS.md` and `.scaffold/*` guidance files in the current directory. It is not a runtime workflow controller, an authoritative plan-state protocol, or a security mechanism.

---

## How It Works

`pi-xai-oauth` registers an OAuth provider called `xai-auth` in pi's provider registry. For a fresh [`xai-auth` login](#authentication), Pi offers two methods when the host supports selection. Otherwise it starts browser login.

- **Browser login (default):** starts a loopback callback listener, opens xAI authorization with PKCE S256, requires matching state for HTTP or pasted full-redirect callbacks, and verifies the fresh ID token against the pinned issuer/JWKS, ES256 policy, audience, expiry, and nonce.
- **Device code login:** requests a challenge from the pinned first-party device endpoint, shows the verification URL and user code through pi's device UI, and polls the pinned token endpoint only after the server interval. It handles pending/slow-down, denial, expiry, cancellation, malformed responses, and a bounded timeout without displaying the opaque device code or token responses.

Browser discovery, JWKS, and token requests, including refresh, each have a 15-second deadline and a 64-KiB response limit. The deadline covers response body reads and honors caller cancellation.

Only a completed selected login returns access + refresh credentials for pi to persist. It then performs a bounded authenticated `GET https://cli-chat-proxy.grok.com/v1/models-v2`, filters unsafe/API-key-only entries, and immediately replaces the provider catalog. All OAuth-backed Responses traffic uses xAI's session-token proxy; proxy requests truthfully identify `pi-xai-oauth`, protect internally owned metadata from caller overrides, and include the required auth, client-mode, request, conversation, session, and model fields. Streaming requests explicitly negotiate server-sent events; direct Responses requests remain JSON.

Browser login still supports the **complete redirect URL** paste fallback when localhost is unreachable. The URL must contain the matching OAuth `state`; raw authorization codes are not accepted. Device login is the cleaner choice when the browser cannot reach the pi process.

---

## Installation

### One-command install (recommended)

```bash
npx pi-xai-oauth
```

Setup installs `npm:pi-xai-oauth` into Pi and removes duplicate package entries. It updates the model selection according to the existing provider.

| Current provider | What setup does |
| --- | --- |
| Missing or blank | Selects `xai`, `grok-4.6` and `high` thinking, replacing any orphaned model or thinking choice. |
| `xai` or `xai-auth` | Keeps the provider and fills only blank model and thinking choices with `grok-4.6` and `high`. |
| Any other provider | Leaves the provider, model and thinking level unchanged. |

Pi's built-in `xai` and the package's optional `xai-auth` both support `/xai-tools` and OAuth subscription usage.

### Manual install

```bash
pi install npm:pi-xai-oauth
```

### GitHub Packages mirror

Every release is also published as `@blockedpath/pi-xai-oauth` on GitHub Packages. GitHub creates the package privately on its first publication; a package administrator must open the new package's settings and change its visibility to public once. GitHub still requires authentication when installing public npm packages: create a classic personal access token with `read:packages`, then authenticate with the token as your password. The generated user-level npm credentials must never be committed.

```bash
npm login --scope=@blockedpath --auth-type=legacy --registry=https://npm.pkg.github.com
pi install npm:@blockedpath/pi-xai-oauth
```

The scoped setup command is also available after authentication:

```bash
npx @blockedpath/pi-xai-oauth
```

Use either the npmjs package or the GitHub Packages mirror, never both. They contain the same extension and version; npmjs remains the simpler public installation path because it does not require GitHub registry authentication.

Recommended settings for native SuperGrok chat plus this package's tools/usage:

```bash
# In ~/.pi/agent/settings.json:
{
  "defaultProvider": "xai",
  "defaultModel": "grok-4.6",
  "defaultThinkingLevel": "high"
}
```

See [Authentication](#authentication) for the built-in chat and optional OAuth catalog login paths, including older Pi versions.

> **⚠️ Important: install only one copy**
>
> `pi-xai-oauth` registers fixed private tool names such as `xai_generate_text`, `xai_grok_web_search`, and `xai_x_search`. If you install more than one copy — for example `npm:pi-xai-oauth` plus `npm:@blockedpath/pi-xai-oauth`, a local checkout, or two different local checkouts — pi will fail to start with `Tool "xai_generate_text" conflicts with ...` errors. The setup CLI prunes npmjs/GitHub/local aliases, but manual installs must still keep only one.
>
> Check with:
>
> ```bash
> pi list
> ```
>
> For local development, keep only this checkout:
>
> ```bash
> pi remove npm:pi-xai-oauth
> pi remove /path/to/other/pi-xai-oauth-copy
> pi install .
> ```
>
> For the published npm package, remove local checkouts:
>
> ```bash
> pi remove /path/to/local/pi-xai-oauth-copy
> pi install npm:pi-xai-oauth
> ```
>
> Use the exact package spec/path shown by `pi list` when removing duplicates.

---

## Pi Compatibility

Version 1.7.4 uses the same bounded range for both Pi runtime peers:

```text
@earendil-works/pi-ai:            >=0.80.1 <0.85.0 || >=0.85.1 <0.88.0 || >=1.0.0 <1.8.0
@earendil-works/pi-coding-agent:  >=0.80.1 <0.85.0 || >=0.85.1 <0.88.0 || >=1.0.0 <1.8.0
```

The lower boundary is **0.80.1**, the first published Pi 0.80 release. It provides the `@earendil-works/pi-ai/compat` transport used by this extension and the matching Pi 0.80 extension-loader contract. The packed package's complete test and typecheck suites run against exact 0.80.1 in CI. The other matrix boundary is exact **1.7.0**, the latest release inside the allowed lines when this policy was last reviewed. Pi 0.80.8 introduced the unified `ModelRuntime` credential API and replaced the exported `AuthStorage` surface with `readStoredCredential()` for one-off reads. Pi 0.83 added five-minute-early OAuth refresh, and Pi 0.84 added cross-process credential reloads, bounded refresh locking, concrete refresh abort signals, and generation-checked model-catalog publication. This package supports the 0.80.1 legacy surface and the newer ModelRuntime/ModelRegistry contracts through bounded compatibility paths; its OAuth callback forwards Pi 0.84's abort signal through the pinned token exchange. Pi 0.82 also began exposing `PI_*` session metadata to `bash`; the Grok-native `run_terminal_command` adapter deliberately suppresses that metadata, including inherited stale parent values on Pi 0.80.1, through the `spawnHook` available across the entire supported range.

Pi 0.86 moves provider system instructions and tool declarations into normalized transcript messages. The Responses adapter uses Pi's native normalizer when available, preserving system/tool deltas and reasoning-recovery behavior; older Pi versions retain their legacy top-level prompt/tools unchanged. Both 0.86.0 and 0.86.1 passed clean packed candidate validation before widening this range.

Pi 0.87.0, 0.87.1, 1.0.0, 1.1.0, 1.2.0, 1.3.0, 1.4.0, 1.5.0, 1.5.2, 1.6.0, 1.6.1, and 1.7.0 passed clean packed candidate tests, loader checks, CLI checks, and typechecks before widening this range, and Pi 1.0.4 passed the same checks as an intermediate tested boundary. Pi 1.0.x through 1.7.0 retain the Responses compatibility dispatcher, native context normalizer, and credential APIs used here; Pi 1.1.0's extension-facing changes are additive (tool-render `durationMs` and `outputPad`, and `aborted` on `agent_settled`) and need no migration, and Pi 1.2.0, 1.3.0, and 1.4.0 needed no extension changes. Pi 1.4.0's pi-ai breaking changes (`telemetryContext` → `telemetry`, the removed `getPiUserAgent()`, and the new `resolveTranscriptTools()` signature) touch nothing this package imports; the extension keeps sending its own `User-Agent` on every pinned xAI route. Pi 1.5.0's pi-ai no longer re-exports TypeBox and validates tool arguments through `@earendil-works/pi-schema`; the Grok-native adapters already import `Type` from `typebox` directly, which Pi's extension loader still provides, and this package's tool schemas are plain JSON Schema without refinements, codecs, or custom formats, so validation behavior is unchanged. Pi 1.5.0 also passes npm the agent directory's resolved real path during `pi update`, which the isolated update check accounts for. Pi 1.6.0's extension-facing breaking change makes component `render()` return `readonly string[]` and lets `Container` reuse a cached array; the `/xai-tools` and voice overlays build a new array on every render and never modify Pi's render output, so they need no change. Pi 1.6.1 replaces the `showCacheMissNotices` setting and its `SettingsManager` accessors with per-notice settings, which this package does not use. Pi 1.7.0 removes Pi's install telemetry (`/api/report-install`, `enableInstallTelemetry`, and `PI_TELEMETRY`), which this package never used, and keeps `PI_CODING_AGENT_DIR` working alongside its new `--agent-dir` flag. Pi 1.4.0 also added the `xhigh` thinking level to Pi's built-in `xai` Grok 4.3 and Grok 4.5 entries; the reasoning-parity test derives that level from Pi's catalog, while the `xai-auth` known metadata keeps `xhigh` hidden for those two models until authenticated `/models-v2` evidence names it. Pi 1.4.0 further activates extension tools on resumed sessions and `/tree` navigation unless they register `defaultActive: false`; this package's credit-gated xAI tools remain opt-in regardless, because execution checks the explicit opt-in set and `before_agent_start` removes any non-opted-in network tool before each model request. The package also checks the real `pi --version`, `pi update`, and `pi update npm:pi-xai-oauth` commands with an isolated updater fixture. The update checks verify command dispatch without installing packages or accessing the network.

Pi **0.85.0 is explicitly excluded** because its packaged SDK imports fail on a missing `@earendil-works/pi-server` dependency ([upstream issue #9132](https://github.com/earendil-works/pi/issues/9132)); Pi 0.85.1 fixes that packaging defect. The pre-1.0 `<0.88.0` boundary remains deliberate; the unreviewed 0.99 releases stay outside the range. Pi 1.x support occupies a separate `>=1.0.0 <1.8.0` interval covering the reviewed 1.0 through 1.7 lines. A new minor line must pass the packed compatibility suite before support is claimed, and the registry gate flags newer releases inside the range for review. Strict npm peer resolution rejects 0.79.10, 0.85.0, the 0.88.0 gap sentinel, published 0.99.0, and the 1.8.0 upper sentinel. One upstream caveat: pi-coding-agent 1.1.0 depends on `@earendil-works/pi-codemode` `^1.1.0`, and pi-codemode 1.2.0 removed the `MCP_TYPESCRIPT_PREAMBLE` export that 1.1.0 imports, so installing the exact 1.1.0 pair without a lockfile now fails to load; locked installs keep working, and fresh installs should use Pi 1.2.0 or newer (Pi 1.3.0 pins its internal packages to exact releases). Older `pi-xai-oauth` releases keep their published upper bounds (`<1.5.0` for 1.7.3, `<1.3.0` for 1.7.2, `<1.2.0` for 1.7.0–1.7.1, `<1.1.0` for 1.6.1, and `<0.87.0` for 1.6.0); upgrade to 1.7.4 for Pi 1.5, 1.6, and 1.7 support.

Check your installed Pi version with `pi --version`. Bare `pi update` updates Pi itself. Use `pi update npm:pi-xai-oauth` to update this extension, or `pi update npm:@blockedpath/pi-xai-oauth` for the GitHub Packages mirror.

Older `pi-xai-oauth` 1.2.4 builds supported Pi 0.79.8's then-current Responses guard. Current code uses the Pi 0.80 compat dispatcher after the 1.3.2 export migration and 1.3.3 loader-resolution fix, so that historical statement is not the current minimum.

The xAI transport contract is tracked separately from Pi package compatibility. See [Grok Build wire-protocol compatibility](compatibility/grok-build-wire-protocol.md) for the pinned upstream revision, route/header matrix, identity and ID-ownership policy, encrypted-reasoning replay contract, safe errors, and repeatable review procedure.

### Encrypted reasoning replay

On the pinned OAuth Responses route, requests default an absent `store` to `false` and request `reasoning.encrypted_content`. Pi retains completed reasoning output items as opaque state and replays them inline only when the provider, API, and exact model still match. Switching targets drops that replay; compaction may intentionally replace older active context.

`store: false` disables server-side response storage, but it does **not** mean no local sensitive state. Complete encrypted reasoning items are stored in ordinary Pi session JSONL under Pi's normal permissions and retention. This package does not separately encrypt that file, copy reasoning into another cache, or protect it from the user or trusted local extensions.

If xAI reports that encrypted reasoning is incompatible with the selected model, the `xai-auth` stream retries once in the same turn without the rejected encrypted reasoning. This requires replayed reasoning in the final request, no assistant content forwarded, and no cancellation. Recovery is silent on success. A failed retry returns its own redacted error, such as HTTP 503, without a third attempt. Another reasoning mismatch returns the fixed clean-session/turn guidance. Cancellation and local validation failures retain their existing behavior. Requests without replayed reasoning and unrelated errors are not retried.

The retry preserves visible conversation and tool-result history, session affinity, and the encrypted-output include policy. It uses a new request ID and repeats payload hooks and local entitlement/image guards; enabled vision routing may therefore make another description request. Failed recovery retains a token-free marker in session history so later requests to the same model continue to omit the rejected reasoning. Older history with fixed mismatch guidance also retains this protection. Successful turns resume normal eligible replay, and switching targets retains the existing cross-model replay protection. Direct Responses helpers do not automatically retry.

---

## Authentication

Start `pi`. For default chat, enter `/login xai`. For the extension's account-specific Responses catalog, enter `/login xai-auth`. On older Pi versions that accept only `/login`, select the provider from the menu. On Pi 0.80.1 use the extension's `xai-auth` entry for OAuth.

**How `xai-auth` login works**

1. Pi checks for existing Grok CLI credentials (`~/.grok/auth.json`). If found, it asks if you want to reuse them without modifying that file.
2. If a fresh login is needed, choose **Browser login (default)** or **Device code login**.
3. Browser login opens xAI in your default browser and completes through the state-bound loopback/full-redirect flow.
4. Device login displays a clickable verification URL and user code. Open it on any browser-capable device, confirm the code, and leave pi open while it waits. Press Escape to cancel safely.
5. Only successful access + refresh credentials are stored by pi and refreshed automatically.

Fresh logins request xAI's current eight-scope Grok client grant, including `conversations:read` and `conversations:write`. Credentials created before those scopes were added remain refreshable: refresh preserves the existing grant and does not renegotiate scopes.

> **Need the new conversation scopes?** Run `/login xai-auth` for a fresh authorization grant. If pi finds `~/.grok/auth.json` and asks whether to reuse it, answer **`n`** and choose the browser or device method; reusing or refreshing an older credential will not add scopes. You do not need to re-login merely to keep using an older credential that already works for your requests.
>
> **Choosing a different browser/profile?** The instructions in the TUI explain how. You can copy the shown authorization URL and open it manually in your preferred browser.
>
> **Which method should I choose?** Use **Browser login** on a normal desktop where the browser can reach pi's loopback listener. Use **Device code login** for SSH, WSL, Docker/dev containers, remote VMs/workspaces, or other human-operated headless sessions. Device login is not intended for unattended automation because a person must approve the displayed code. If you stay with browser login remotely, paste the complete failed redirect URL—not a raw code—so pi can verify state.

### Re-authenticating

Pi refreshes tokens automatically. For a new `xai-auth` grant, repeat the login, decline Grok CLI credential reuse if prompted and complete browser or device authorization. Cancelling leaves your previous credentials intact.

---

## Usage

Once authenticated, start using Grok:

```bash
pi "Explain quantum computing like I'm 5"
```

Or choose an entitled model from the extension’s OAuth catalog:

```bash
pi --provider xai-auth --model grok-4.6 "Write a poem about Rust"
```

### Subscription usage (unofficial)

Run an explicit one-shot usage lookup from pi:

```text
/xai-usage
```

The command displays only validated fields that xAI actually returned, such as included usage percentage, legacy included-credit totals, current reset time, on-demand usage/cap, prepaid balance, and bounded history count. Missing optional fields stay omitted.

The billing surface is **not a stable public xAI API**. This implementation is pinned to [`xai-org/grok-build@b189869`](https://github.com/xai-org/grok-build/blob/b189869b7755d2b482969acf6c92da3ecfeffd36/crates/codegen/xai-grok-shell/src/extensions/billing.rs): it first makes authenticated `GET /v1/user`, uses the returned validated `userId` only for the immediately following `GET /v1/billing?format=credits`, then discards it. The command accepts a current Pi-stored OAuth credential under this package's `xai-auth` provider or Pi's built-in `xai` SuperGrok/X Premium provider, and rejects stored, environment, or runtime API-key provenance. Account identity, bearer/authenticated headers, and raw response bodies are never logged, displayed, cached, or persisted. If identity cannot be resolved safely, billing is not requested.

To export a fresh usage snapshot as copyable CSV in the Pi TUI or RPC UI:

```text
/xai-usage csv
```

Copy the CSV notification into a `.csv` file or spreadsheet import. This command does not write a file, cache a snapshot, or enable status. It uses the same bounded, OAuth-only identity-first lookup as `/xai-usage`, without pagination or extra requests. Output contains a header, at most one `current` row, and up to 24 validated `history` rows in response order, with comma-separated fields and CRLF record endings. The `current` row is omitted when all its data cells are blank; valid zero or `false` values retain it. A snapshot with no supported fields produces only the header, while history-only snapshots contain the header and history rows.

Columns are `record_type`, `period_type`, `period_start`, `period_end`, `billing_year`, `billing_month`, `subscription_tier`, `credit_usage_percent`, `monthly_limit_cents`, `included_used_cents`, `on_demand_cap_cents`, `on_demand_used_cents`, `total_used_cents`, `prepaid_balance_cents`, `on_demand_enabled`, and `is_unified_billing_user`. Credit amounts remain integer **cents**, percentages remain numbers on the 0–100 scale, and booleans are `true`/`false`. Missing or inapplicable values are blank, not zero; current `usedCents` maps to `included_used_cents`. `total_used_cents` is **history-only**: it stays blank for `current` because the validated snapshot has no current total. Summing that column covers only returned historical totals, not current usage. Percentages and current totals are not inferred, nor are current subscription settings copied into history rows. Quoted cells escape commas and double quotes; formula-like text beginning with `=`, `+`, `-`, or `@` (including after whitespace) is prefixed with an apostrophe for spreadsheet safety. Only allowlisted normalized usage fields are exported—never identity, bearer headers, or raw usage bodies. Any CSV you save contains billing information; handle it accordingly.

The compact footer status is off by default and requires a separate per-session opt-in while an `xai-auth` or built-in `xai` model is active with Pi-managed OAuth:

```text
/xai-usage status
/xai-usage status on
/xai-usage status off
```

Enabling status performs one immediate lookup. Later refreshes are event-driven after completed turns and occur no more than once per minute. The status disables and clears on model, provider, login, or session changes and on the next extension-handled event after stored OAuth removal; it never refreshes for non-xAI models. Status failures clear silently and never interfere with chat. Every request rejects redirects, has a 15-second timeout, reads at most 64 KiB, and applies bounded JSON depth, collection counts, history length, and numeric ranges.

### Grok voice dictation

Talk instead of typing, like Grok Build's `/voice`. Grok voice uses your **xAI OAuth login** — the same `/login xai-auth` session (or Pi's built-in `xai` SuperGrok/X Premium login) that runs your chats — so no API key is needed. A built-in `xai` API key also works.

| Command | Effect |
| --- | --- |
| `/xai-voice` | Live dictation in the session language (English by default) |
| `/xai-voice es` | Dictate in Spanish and keep Spanish for this Pi session |
| `/xai-voice auto` | Use the system locale's language when Grok supports it |
| `/xai-voice clip` | Record privately and upload once on Enter (kept for the session) |
| `/xai-voice live` | Back to live dictation |

**Ctrl+Space** and **F8** start the same dictation from the editor. Press **Enter** (or Ctrl+Space/F8 again) to insert the text, or **Esc** to discard it. The text lands at the cursor and is never submitted automatically, so you can edit it first.

**Live mode (default).** The microphone streams to xAI's live speech-to-text socket, `wss://api.x.ai/v1/stt`, with your OAuth bearer on the WebSocket handshake — the same route and authorization Grok Build uses — and the Grok voice overlay shows your words as Grok recognizes them, alongside the elapsed time and an input-level meter. Enter sends end-of-audio and inserts the final transcript. Because audio streams while you speak, **Esc discards the text but cannot recall audio already streamed**. If the live connection fails or drops, the recording is still held in memory, so Enter uploads it once through the request/response route instead and tells you so.

**Clip mode.** Audio stays in memory and nothing is sent until you press Enter; Esc discards locally. The clip is then wrapped as WAV and posted once to `https://api.x.ai/v1/stt`.

Both modes:

- Audio is captured by a system recorder as 16 kHz mono PCM, held only in memory, and never written to disk. Capture stops automatically at five minutes (or if the recorder exits) and then waits for you to insert or discard.
- A clip that is still pure silence after ten seconds — the usual symptom of a denied microphone permission — is stopped with a permission hint, and a silent clip is never uploaded.
- Credentials are checked before the microphone opens. Dictation is an explicit command, so it works whichever model is active.
- Requests use only the pinned `api.x.ai` routes, reject redirects, and are time- and size-bounded; xAI error text is never echoed.
- The language enables written-form numbers, currencies, and units. Supported codes: `ar`, `cs`, `da`, `nl`, `en`, `fil`, `fr`, `de`, `hi`, `id`, `it`, `ja`, `ko`, `mk`, `ms`, `fa`, `pl`, `pt`, `ro`, `ru`, `es`, `sv`, `th`, `tr`, `vi`.
- In RPC clients a modal choice replaces the overlay. Pi's RPC host cannot read the client's draft, so the transcript is set as the client's editor text.

Microphone capture uses a recorder already on your system, tried in order:

| Platform | Recorders |
| -------- | --------- |
| Linux | `pw-record` (PipeWire ≥ 1.0), `parec` (PulseAudio), `arecord` (ALSA), `sox` |
| macOS | `sox` (`brew install sox`), `ffmpeg` (`brew install ffmpeg`) |
| Windows / other | `sox` on `PATH` |

On macOS, allow microphone access for your terminal in System Settings → Privacy & Security → Microphone.

### Talk with Grok (voice chat)

Have a spoken conversation with Grok — you talk, Grok talks back. It uses xAI's realtime voice route (`wss://api.x.ai/v1/realtime`, model `grok-voice-latest`) with your **xAI OAuth login** on the WebSocket handshake, the same way OpenClaw's Grok Talk uses a SuperGrok/X Premium sign-in; a built-in `xai` API key also works.

| Command | Effect |
| --- | --- |
| `/xai-talk` | Talk with Grok in the default voice (eve) |
| `/xai-talk ara` | Select Ara. Available voices are eve, ara, rex, sal and leo. |
| `/xai-talk duplex` | Talk over Grok to interrupt it (use headphones) |
| `/xai-talk context` | Let Grok see your recent Pi conversation text |

While the voice chat overlay is open, captions show what you said and what Grok is saying, with the elapsed time and a microphone meter.

| Key | Action |
| --- | ------ |
| Space | Interrupt Grok |
| Enter | End the chat and insert the transcript into Pi's editor (not submitted) |
| Esc | End the chat |

How it works:

- Your microphone streams 24 kHz mono audio to xAI and Grok's reply plays through your speakers via a system audio player. Audio is never written to disk, and only the visible captions are kept.
- **Half-duplex by default:** the microphone is muted while Grok is speaking (plus a short echo tail), so laptop speakers cannot make Grok interrupt itself; press Space to cut Grok off. With headphones, `duplex` keeps the microphone open so speaking interrupts Grok, which trims its memory to what you actually heard.
- `context` adds the recent visible user/assistant text of the current Pi branch (at most 8,000 characters; no tool output or thinking) to Grok's instructions, labelled as reference material. Without it, nothing from your Pi session is sent. Note that this shares that text with xAI even when another provider produced it.
- The voice chat cannot run tools or change files; Grok will suggest dictating or typing requests into Pi. Enter puts the transcript into the editor so you can hand the conversation to the coding agent.
- Conversations end after 30 minutes. Requests use only the pinned route, the bearer is sent only on the handshake, messages and audio chunks are size-bounded, and xAI error text is never echoed.

Playback uses an audio player already on your system, tried in order:

| Platform | Players |
| -------- | ------- |
| Linux | `pw-play` (PipeWire ≥ 1.0), `pacat` (PulseAudio), `aplay` (ALSA), `sox` |
| macOS | `sox` (`brew install sox`), `ffplay` (`brew install ffmpeg`) |
| Windows / other | `sox` on `PATH` |

Microphone capture uses the same recorders as dictation.

### Switching Models

`/model` shows the current authenticated account's xAI catalog plus narrowly scoped compatibility routes whose entitlement source is present. A successful refresh remains authoritative: newly returned entitlement sources appear, removed sources and their compatibility routes disappear, hidden entries are omitted, and known API-key-only models such as `grok-build-0.1` are never advertised through `xai-auth`.

Common catalog entries include:

| Model ID | Description |
| ---------- | ------------- |
| `grok-4.7` | When entitled: current flagship; reasoning low / medium / high (default) / xhigh, 500K context, text+image. |
| `grok-4.6` | **Default and curated offline fallback.** Previous flagship; reasoning low (**fast**) / medium / high (default) / xhigh, 500K context, text+image. |
| `grok-4.5` | When entitled: previous flagship; reasoning low (**fast**) / medium / high (default), 500K context, text+image. |
| `grok-4.3` | OAuth-compatible request model when `grok-4.5` is entitled; keeps authenticated input evidence and conservative catalog-derived limits. |
| `grok-build` | When entitled: Grok Build coding model (same Grok-native tools as other xai-auth models). |
| `grok-composer-2.5-fast` | Compatibility alias of entitled `grok-4.5`; uses the same Grok-native pi tool adapters and no Cursor-named shims. |
| `grok-4.20-0309-reasoning` | When entitled: Grok 4.20 with automatic reasoning. |
| `grok-4.20-0309-non-reasoning` | When entitled: Grok 4.20 non-reasoning variant. |
| `grok-4.20-multi-agent-0309` | When entitled: Grok 4.20 multi-agent research model. |

The exact list is account-specific. Choose one available model in the Pi TUI. Include the provider to select the OAuth catalog explicitly.

```
/model xai-auth/grok-4.7
/model xai-auth/grok-4.6
/model xai-auth/grok-4.5
/model xai-auth/grok-4.3
/model xai-auth/grok-build
/model xai-auth/grok-composer-2.5-fast
/model xai-auth/grok-4.20-0309-reasoning
/model xai-auth/grok-4.20-multi-agent-0309
```

From the command line:

```bash
pi --provider xai-auth --model grok-4.7 "Your prompt here"
pi --provider xai-auth --model grok-4.6 "Use Grok 4.6"
pi --provider xai-auth --model grok-4.5 "Use Grok 4.5"
pi --provider xai-auth --model grok-4.3 "Use Grok 4.3"
pi --provider xai-auth --model grok-build "Implement this feature"
pi --provider xai-auth --model grok-composer-2.5-fast "Refactor this module"
pi --provider xai-auth --model grok-4.20-0309-non-reasoning "Quick answer"
```

### Authenticated input capabilities

When `/models-v2` supplies a valid `acceptsImages` boolean or bounded `inputModalities` array, that authenticated evidence overrides the package's known metadata for the returned model. `acceptsImages` takes precedence over `inputModalities`; entry fields take precedence over the matching `_meta` field. Missing or malformed evidence falls back to known metadata for known models and conservative text input for unknown models. Missing fields do **not** make Composer text-only.

The normalized cache stores only the final modalities and bounded provenance, never the raw catalog fields. Legacy schema-1 caches are migrated in memory without treating their inferred input as authenticated evidence. If an authenticated entitlement explicitly becomes text-only, image-bearing Responses payloads fail locally after payload hooks and before any network request, including `xai_generate_text(image_url)` and `xai_analyze_image`. Image generation is a separate endpoint and is unaffected.

See [Authenticated model input modalities](docs/model-input-modalities.md) for the redacted 2026-07-16 schema observation, pinned xAI source revision, exact precedence, malformed-field policy, and cache migration contract.

#### Opt-in vision routing for explicit text-only entitlements

If—and only if—the active model is an exact authenticated catalog member with validated text-only evidence, `/xai-tools enable vision-routing` can route current image input through a separate exact catalog model with validated text-and-image support. The vision model receives the images in one additional authenticated Responses request; the active model then receives a clearly labeled text description and no image data. Missing fields, curated metadata, aliases, compatibility slugs, and model names such as Composer never qualify either side.

```text
/xai-tools status
/xai-tools enable vision-routing
/xai-tools disable vision-routing
```

Eligible targets are ordered deterministically by normalized exact model ID. Routing is disabled by default, binds to the current source model, and resets on a new session, every model change, leaving xAI, login/account replacement, catalog replacement, or shutdown. Disabled or invalid routing retains the existing local text-only rejection and creates no additional request.

Each routed turn may consume additional allowance, credits, and rate limits. Images are disclosed to the selected vision target, and its generated description becomes potentially sensitive session content supplied to the active model. The package creates no cross-request raw-image or description cache. Cancellation and catalog invalidation stop the remaining route; a failed description never falls back to sending or silently stripping the source image.

### Catalog refresh and cache policy

The normalized, token-free last-known-good catalog is stored at:

```text
~/.pi/agent/cache/pi-xai-oauth/models-v2.json
```

- **Fresh for 15 minutes:** with a usable OAuth credential (or an expired stored credential awaiting pi's lock-protected refresh), startup and `/reload` use the cache immediately and do not make a catalog request. Logged-out startup uses the curated fallback instead of exposing the previous account's cache.
- **Stale refresh:** after 15 minutes, startup performs one authenticated GET bounded to 5 seconds.
- **Transient fallback:** network errors, timeouts, HTTP 408/429/5xx, or a malformed successful response may reuse a validated cache no older than 7 days. A forced/deferred refresh never reuses stale account data; it uses the curated fallback and remains retryable with a one-minute in-session backoff.
- **Auth/permanent failure:** HTTP 401/403 or other permanent 4xx responses invalidate cached entitlements and use the curated `grok-4.6` fallback.
- **Login:** every successful browser, device, or reused-credential `/login xai-auth` forces a refresh with the returned credential, never reuses stale data, and updates `/model` immediately. A failed/cancelled selected login leaves existing credentials and catalog state intact. If catalog refresh alone fails after authentication, login still succeeds and the curated fallback is used.
- **`/reload`:** recreates the extension and follows the same 15-minute policy; it is not an unconditional network refresh.
- **Selection:** if a refresh removes the active xAI model, the next turn switches to an entitled xAI replacement when available; otherwise it aborts before sending an unentitled request.

The cache stores only normalized model definitions, bounded input-capability provenance, and timestamps. It never stores access/refresh/ID tokens, auth headers, raw endpoint responses, endpoint fields, or account identity fields. Startup does not expose a previous account's fresh cache when no credential exists, and a credential-file modification newer than the cache forces discovery. If an exceptional filesystem error prevents replacing or deleting an old cache, a token-free `.invalidated` sidecar suppresses it until a later successful atomic write. A token-free cache still cannot distinguish an external account replacement that deliberately preserves the credential file's timestamp; in-product login always bypasses and replaces the cache.

### Reasoning / Thinking Levels

Grok 4.7, Grok 4.6, Grok 4.5, and the entitlement-gated Grok 4.3 compatibility route expose configurable thinking levels via `model:effort` syntax or the `/thinking` command on Pi versions that offer it. On older versions such as 0.80.1, use the thinking-level shortcut shown by Pi. Lowering reasoning effort to `low` can reduce latency on the same model ID; it does not enable the restricted Grok 4.7 Fast service.

```
/thinking xhigh
/thinking high
/thinking medium
/thinking low
```

Or via CLI:

```bash
pi --provider xai-auth --model grok-4.6:high "Solve a complex math problem"
pi --provider xai-auth --model grok-4.6:xhigh "Deep multi-step design review"
pi --provider xai-auth --model grok-4.6:medium "Summarize this design doc"
pi --provider xai-auth --model grok-4.6:low "What's the weather?"   # fast / latency-sensitive
```

| Effort | Grok 4.7 / 4.6 behavior | Best for |
| -------- | ----------------------------------- | ---------- |
| **`xhigh`** | Highest advertised reasoning effort | Hardest multi-step design and analysis |
| **`high`** (default) | More reasoning tokens, deeper thinking | Hard coding, complex math, multi-step logic |
| **`medium`** | Balanced thinking vs latency | Analysis and longer-context work |
| **`low`** | Some reasoning, lower latency | Latency-sensitive agents and simple tool calling |

`grok-4.7` and `grok-4.6` default to **high** when no effort is specified; reasoning **cannot be disabled** (`/thinking off` is not supported for these models). Every model selected through the OAuth-only `xai-auth` runtime catalog sends Responses traffic through xAI's Grok CLI session endpoint using the same X account OAuth token. An entitled `grok-build` entry still receives its legacy Responses payload/header compatibility behavior, while every `xai-auth` model uses the same Grok-native local tool adapters. The Composer alias (`grok-composer-2.5-fast`) follows the Grok 4.5 payload path. `grok-4.20-0309-reasoning` reasons automatically and does not accept a configurable effort parameter. `grok-4.20-multi-agent-0309` uses `medium` for 4 agents and `high` for 16 agents.

#### Switching between `xai` and `xai-auth`

Setup seeds Pi's built-in `xai` provider when no provider is configured, so the same Grok model can be reached through two separate catalogs. They are deliberately **not** merged: built-in `xai` is Pi's generated API-key catalog, while `xai-auth` derives levels from your authenticated `/models-v2` entitlements plus bounded known metadata. Levels can therefore differ:

| Model | Built-in `xai` | `xai-auth` | Why |
| ------- | ---------------- | ------------ | ----- |
| `grok-4.7` | follows Pi's generated catalog when present | `minimal` / `low` / `medium` / `high` / `xhigh` | Known metadata follows official docs; authenticated levels override it. Pi's `minimal` maps to xAI `low`. This package does not modify built-in `xai`. |
| `grok-4.6` | follows Pi's generated catalog when present | `minimal` / `low` / `medium` / `high` / `xhigh` | **Intentional.** `xai-auth` maps Pi's `minimal` onto xAI's `low`, and advertises `xhigh` when `/models-v2` lists it. |
| `grok-4.5` | From Pi 0.81, `low` / `medium` / `high`. Pi 1.4+ adds `xhigh`. | `minimal` / `low` / `medium` / `high` | `xai-auth` maps `minimal` to `low` on the wire. |
| `grok-4.3` | `off` / `low` / `medium` / `high`. Also `minimal` before Pi 0.84.3 and `xhigh` from Pi 1.4. | `off` / `minimal` / `low` / `medium` / `high` | Built-in levels follow the installed Pi catalog. |
| `grok-build-0.1` | Removed in Pi 0.85 | **never advertised** | API-key-only model. |

Authenticated evidence always wins on the `xai-auth` path. If `/models-v2` reports `supports_reasoning_effort: false`, the model drops to `off` only even when known metadata lists `low`/`medium`/`high`. Levels absent from `reasoning_efforts` stay hidden, and Pi clamps a request for a hidden level down to the nearest advertised one. `xhigh` appears when the catalog names xAI's `xhigh` or `max` effort; Pi's own `max` level is never advertised for Grok.

### Grok 4.7 source notes

- [Official overview](https://docs.x.ai/overview) and [Grok 4.7 model details](https://docs.x.ai/developers/models/grok-4.7) — exact model ID, Responses support, text+image input, 500K context, and standard-tier $2/$0.50/$6 input/cache-read/output pricing per million tokens.
- [Reasoning documentation](https://docs.x.ai/developers/model-capabilities/text/reasoning) — low/medium/high/xhigh, default high, no reasoning-off mode. Public Responses returns encrypted reasoning by default; the existing exact-model replay and `store: false` policy is unchanged.
- [Pricing](https://docs.x.ai/developers/pricing) — long-context standard pricing is $4/$1/$12 per million input/cache-read/output tokens from the 200K prompt threshold. Package cost metadata retains short-context rates, not tier-aware billing. Grok 4.7 Fast has separate rates and is restricted to Cursor/Grok Build.

No Grok 4.7-specific output-token maximum is published on the model page. Known metadata retains the existing 131,072-token Responses default only when no authenticated completion limit is supplied. An explicitly authorized, redacted OAuth catalog check found a Grok 4.7 entry advertising 500,000 context tokens and 1,000,000 completion tokens independently. Valid completion limits are clamped to the context window for Pi (500,000 in that case), not used to discard the model. Regression fixtures retain only allowlisted model metadata; no raw authenticated response is stored, and no live generation was tested. Grok 4.7 is never inferred from a Grok 4.6/4.5 entitlement, and no new alias is added.

If an earlier build cached a catalog without Grok 4.7, reload the updated extension and use `/login xai-auth` to force an account-bound catalog refresh. `/reload` alone still respects the 15-minute catalog cache TTL.

### Grok 4.7 Fast source notes

- [Pricing](https://docs.x.ai/developers/pricing) — "Grok 4.7 Fast is the same Grok 4.7 model served on faster infrastructure. It costs 2x the standard token rates, or 1.5x for long-context requests. It's available only in Cursor and Grok Build, and is billed through your plan there. It is not available on the public xAI API, and Grok Build's free tier does not include it." The rate card lists $4.00/$1.00/$12.00 per million input/cached-input/output tokens below 200K prompt tokens and $6.00/$1.50/$18.00 above. Package cost metadata keeps the short-context rates.
- [Grok 4.7 overview](https://docs.x.ai/developers/grok-4-7) and [release notes](https://docs.x.ai/developers/release-notes) — "Grok 4.7 Fast is the same model served on faster infrastructure" / "Grok 4.7 Fast is the same model"; the same release note gives Grok 4.7 a 500K context, text and image input with text-only output, no text output limit, and low/medium/high/xhigh reasoning. The [announcement](https://x.ai/news/grok-4-7) adds "a fast variant with twice the output speed at twice the price."

xAI does not publish the slug `grok-4.7-build-fast`; the authenticated Grok Build catalog supplies it with the display name "Grok 4.7 Fast", a context window, and reasoning efforts, but no modality or completion-limit evidence. A partial known-metadata overlay therefore fills only those gaps: text+image input (confirmed live, below) and the published Fast rate card. When no authenticated completion limit is present, the package applies the same 131,072-token Responses default it uses for Grok 4.7 instead of the 16,384-token unknown-model fallback; that number is package policy, not an xAI figure (xAI publishes no numeric limit and describes Grok 4.7 as having no text output limit). Context window, reasoning, and thinking levels always come from the authenticated catalog's evidence through the same rules as every catalog model: an explicit effort list or default effort, or `supports_reasoning_effort: true`, which the package maps to low/medium/high for any model. When that yields xAI `low`, Pi `minimal` is sent as `low`, as for Grok 4.7. Authenticated context, efforts, limits, and modality denials still win. Image input was independently confirmed on 2026-10-02 with one explicitly authorized live request on an entitled account: a Responses request through the pinned CLI proxy to `grok-4.7-build-fast`, carrying a generated 64×64 solid-red PNG as `input_image` with the prompt "What single color fills this image? Reply with exactly one lowercase word.", returned model `grok-4.7-build-fast` with the answer `red` (1,299 input and 37 output tokens). No credential, header, or raw response body was retained. xAI publishes no Fast-specific context window, output limit, or reasoning list, so the overlay supplies none of them beyond the labeled output policy. The slug is advertised only when an account's own catalog lists it; it is never inferred from a Grok 4.7 entitlement.

### Grok 4.6 source notes

Official xAI sources used for this catalog update:

- [Grok 4.6 model details](https://docs.x.ai/developers/models/grok-4.6) — text+image input, 500K context window, cached input pricing, regions, and rate-limit snapshot.
- [Grok 4.6 announcement](https://x.ai/news/grok-4-6) — product positioning and availability notes.
- Live authenticated `GET https://cli-chat-proxy.grok.com/v1/models-v2` — confirms OAuth entitlement of `grok-4.6` with reasoning efforts `low` / `medium` / `high` / `xhigh`.
- Live authenticated `GET https://api.x.ai/v1/models` — confirms API model id `grok-4.6` and standard-tier pricing.

No Grok 4.6-specific max-output-token limit was published in the xAI model docs during this update. The package keeps the existing Grok Responses max-token ceiling as a placeholder until xAI publishes official model metadata for that field.

### Grok-native tools

For every active `xai-auth` model, this package advertises Grok-native client names—using the same name-override idea as Grok's `ToolConfig::with_name()`—and maps them onto pi capabilities:

| Grok-native tool | pi capability used underneath |
| ------------------ | ------------------------------- |
| `read_file` | `read` |
| `search_replace` | strict exact-string replacement; `write` when `old_string` is empty |
| `list_dir` | `ls` |
| `grep` | bounded local content search |
| `run_terminal_command` | `bash` |
| `web_search` | xAI native web search (opt-in via `/xai-tools`) |

The model-facing fields follow Grok's contract: `target_file` plus signed `offset`, unsigned `limit`, `pages`, and `format` for `read_file`; `file_path`, `old_string`, `new_string`, and optional `replace_all` for `search_replace`; `target_directory` for `list_dir`; Grok's path/glob/context fields for `grep`; and millisecond `timeout` plus `description`/`background` for `run_terminal_command`. Pi has no managed background-task lifecycle, so `background: true` is rejected explicitly rather than being silently run in the foreground. PDF page rendering is not available through pi's text reader, so PDF `read_file` calls fail with an explicit guidance error. The local `grep` adapter preserves Grok's bounded output and timeout behavior while using a conservative workspace-only matcher and file-type subset. `web_search` preserves the optional `allowed_domains` list exactly.

The direct `read_file`, `search_replace`, `list_dir`, and `grep` adapters accept relative paths and absolute paths whose resolved target stays inside the active workspace. Escaping `..` traversal, outside absolute paths, and symlinks that resolve outside are rejected. `search_replace` may create a missing leaf only when its resolved physical parent remains inside the workspace. Package-owned full-file reads used for negative-offset `read_file` and exact `search_replace` are capped at 5,000,000 bytes.

`run_terminal_command` is deliberately outside that direct-adapter containment policy: it delegates the command to pi's `bash` tool and may access paths outside the workspace. These checks are defense-in-depth for the direct file adapters, not a complete filesystem sandbox for the coding agent. Commands remain foreground-only and retain pi's cancellation, timeout, and output-truncation behavior.

Unlike pi's built-in `bash` tool on Pi 0.82+, this adapter does **not** expose `PI_SESSION_ID`, `PI_SESSION_FILE`, `PI_PROVIDER`, `PI_MODEL`, or `PI_REASONING_LEVEL` to its child process. The terminal command is authored by a remote model rather than directly by the local operator, and `PI_SESSION_FILE` points directly at the active transcript JSONL. Making that path available would turn broad local shell access into a one-step transcript-discovery channel without enabling any Grok tool contract. A cross-version `spawnHook` removes all five names after pi constructs the child environment; this also removes stale values inherited from a parent process on Pi 0.80.1, where the newer `exposeSessionEnvironment` option does not exist. Other inherited environment variables are unchanged.

Legacy Cursor names (`Read`, `Shell`, `WebSearch`, and similar) are no longer registered by this package. Local Grok-native adapters enable automatically only for `xai-auth` and clear when you leave that provider without mutating same-named public tools owned by other extensions. Internally they use collision-free `xai_grok_*` dispatcher names, then expose the official public names only in the current package-owned xAI request, so unrelated extensions can keep their own public tools. The network-backed `web_search` remains opt-in and also supports Pi's built-in `xai` models.

---

## Custom Tools

This package registers credential-backed custom tools that make additional xAI API requests. They appear alongside your other agent tools in the pi TUI, but all of them are **inactive by default**. For Pi's built-in `xai` provider, SuperGrok/X Premium OAuth uses the subscription session route while API-key provenance uses the public `api.x.ai` route.

This opt-in boundary applies only to the extra tools below. Normal conversation continues through the selected provider: this package owns `xai-auth` chat/catalog/stream behavior and does not replace or intercept Pi's built-in `xai` transport.

| Tool | Category | Additional usage / cost risk |
| ------ | ---------- | ------------------------------ |
| `xai_generate_text` | Generation | Separate model-token usage |
| `xai_x_search` | Search | Model tokens plus native tool usage |
| `xai_multi_agent` | Research | High/variable: 4 or 16 agents plus web/X tools |
| `xai_deep_research` | Research | High/variable model and web/X tool usage |
| `xai_code_execution` | Execution | Model tokens plus code-interpreter usage |
| `xai_generate_image` | Image generation | Charged per generated image; supports 1-4 images |
| `xai_edit_image` | Image editing | Imagine usage for one output conditioned on 1-3 local references |
| `xai_image_to_video` | Video generation | High-cost, long-running 6- or 10-second video generation |
| `xai_text_to_speech` | Voice | Charged per synthesized character |
| `xai_transcribe_audio` | Voice | Speech-to-text usage for one local audio file |
| `xai_analyze_image` | Vision | Separate model-token and image-input usage |
| `xai_critique` | Reasoning | Separate high-reasoning model-token usage |
| `web_search` | Search | Model tokens plus native tool usage |

**How to use them:** Select an `xai-auth` model or Pi built-in `xai` model, enable only the tool you want through `/xai-tools`, then explicitly request that tool in your prompt or agent workflow. Credential lookup stays on the active xAI-compatible provider (`xai-auth` OAuth, or built-in `xai` OAuth/API keys) and the existing Grok CLI credential fallback; it does not silently borrow a sibling provider's stored credentials. Enabling a tool makes it available; it is not permission for the model to call it without user intent.

Every new session resets all network-backed tools to inactive. Switching to a non-xAI model disables them immediately, and switching back does not restore them. Grok-native local filesystem and shell tools remain automatic only for `xai-auth`; built-in `xai` models receive no package-owned local adapters.

In the pi TUI, select an `xai-auth` or built-in `xai` model and run:

```text
/xai-tools
```

The picker shows each tool's category and cost-risk context, warns that calls may use xAI credits, and applies changes only to the current xAI session. Use ↑/↓ to move, Enter or Space to toggle a tool in place, and Escape when done; the highlighted row stays put after each toggle. You can also manage one tool directly:

```text
/xai-tools status
/xai-tools enable web_search
/xai-tools disable web_search
/xai-tools enable xai_generate_image
/xai-tools enable xai_edit_image
/xai-tools enable xai_image_to_video
/xai-tools enable xai_text_to_speech
/xai-tools enable xai_transcribe_audio
/xai-tools enable vision-routing
/xai-tools disable vision-routing
```

`vision-routing` is transport policy rather than a callable model tool, so it never enters Pi's active-tool registry. It appears only when exact authenticated capability evidence supports a text-only source and a separate text-and-image target. `web_search` appears once in the picker for any active xAI model (still opt-in); the older `xai_web_search` spelling remains accepted only as a backward-compatible `/xai-tools enable` or `disable` argument. `/xai-tools` is owned by this package; it does not depend on pi's optional example `/tools` extension.

Extension authors that drive `/xai-tools` through `pi.events` must follow the listener-owned [xAI tools menu bridge protocol v1](docs/bridge-xai-tools.md), including its early `open` launch acknowledgement and honest success/error results.

> **Tip:** See the ⚠️ warning above about local vs published package conflicts.

### `xai_generate_text`

Opt-in text generation with full reasoning and stateful conversations. Enable it through `/xai-tools` first.

```json
{
  "prompt": "Explain neural networks",
  "model": "grok-4.6",
  "reasoning_effort": "high"
}
```

### `xai_multi_agent`

Opt-in deep multi-agent research using Grok's multi-agent model plus native web and X search tools. Enable it through `/xai-tools` first.

```json
{
  "query": "Latest advances in LLM quantization",
  "num_agents": 16,
  "reasoning_effort": "high"
}
```

### `web_search`

Opt-in search using xAI's native `web_search` tool and the active xAI model. Enable it through `/xai-tools` first. The optional `allowed_domains` list is forwarded unchanged.

```json
{
  "query": "Rust vs Go performance 2026",
  "allowed_domains": ["rust-lang.org", "go.dev"]
}
```

### `xai_x_search`

Opt-in X (Twitter) search using xAI's native `x_search` tool and the active xAI model. Enable it through `/xai-tools` first.

```json
{
  "query": "grok 4.5"
}
```

### `xai_code_execution`

Opt-in Python-oriented analysis using xAI's native `code_interpreter` tool. Enable it through `/xai-tools` first.

```json
{
  "code": "print(sum(range(100)))"
}
```

### `xai_generate_image`

Opt-in paid image generation with xAI's current image generation model. Enable it through `/xai-tools` first, and request it explicitly in your prompt.

```json
{
  "prompt": "A clean product diagram of an OAuth flow",
  "model": "grok-imagine-image-2.0"
}
```

### `xai_analyze_image`

Opt-in analysis of an image URL, data URL, or bounded local `.png` / `.jpg` path with Grok vision. Local files must be inside the active workspace. Enable it through `/xai-tools` first.

```json
{
  "image": "assets/screenshot.png",
  "question": "What error is visible?"
}
```

Legacy local image inputs are limited to byte-validated PNG/JPEG regular files inside the
active workspace. Paths are resolved through realpath, so traversal and outward symlinks are
rejected; reads are capped at 8 MiB and 12 million decoded pixels before base64 encoding.
Absolute paths and `file://` URLs remain compatible only when their resolved file is inside
that workspace.

### `xai_edit_image`

Opt-in paid image editing through xAI Imagine. Enable it through `/xai-tools` first, then explicitly request the edit. Supply one to three references. One reference preserves its input aspect ratio; a supported `aspect_ratio` may be supplied but is omitted from the wire. Multiple references require a supported `aspect_ratio`.

```json
{
  "prompt": "Keep the subject, replace the background with a clean studio gradient",
  "image": [{ "path": "assets/reference.png" }]
}
```

References are limited to 1-3 byte-validated PNG/JPEG files inside the current workspace or strict bounded `data:image/png;base64,...` / `data:image/jpeg;base64,...` values. Paths are resolved through realpath, so `..` escapes and symlinks leaving the workspace are rejected. HTTPS URLs, `file://` URLs, current-turn attachment tokens, arbitrary outside paths, SVG, WebP, GIF, and HEIC are intentionally unsupported.

Reference handling uses the pinned Grok Build policy as its starting point: sources are capped at 8 MiB and 12 million decoded pixels; compatible references up to 400 KiB pass through after decode verification; larger references are re-encoded under 400 KiB with a 768 px maximum side, a 256 px compression floor, and reviewed quality steps. The package separately limits aggregate reference bytes to 1,200 KiB and caps reference count, request JSON, response JSON, output base64, decoded output bytes, output pixels, and output dimensions.

Exactly one verified PNG/JPEG output is saved atomically with a collision-resistant name under Pi's session directory at `pi-xai-oauth/<session-hash>/image-edits/`. Directories use mode `0700`, files use `0600`, and the tool returns path/dimension/size metadata instead of raw base64. Prompts, source paths, data URLs, image bytes, credentials, headers, and raw authenticated error bodies are never included in image-edit errors.

Image editing can consume xAI Imagine allowances, credits, or rate limits. Exact pricing and quota behavior are controlled by xAI; see [xAI pricing](https://docs.x.ai/developers/pricing) before enabling the tool.

### `xai_image_to_video`

Opt-in high-cost image-to-video generation through `grok-imagine-video-1.5-preview`. Enable it explicitly, then provide exactly one bounded workspace PNG/JPEG or strict PNG/JPEG data URL. Remote source URLs and multi-reference video generation are intentionally unsupported.

```json
{
  "image": { "path": "assets/reference.png" },
  "prompt": "Slow camera push-in with subtle ambient motion",
  "duration": 6,
  "resolution": "480p"
}
```

Duration is `6` or `10` seconds (default `6`); resolution is `480p` or `720p` (default `480p`). The client waits five seconds before its first status request, polls every five seconds, and stops local tracking after five minutes. Video generation can be expensive and rate-limited. Cancelling Pi stops local waiting, requests, download, and partial-file writes, but the submitted remote xAI job is **not cancelled** and may continue consuming usage or credits.

Completed MP4s are downloaded without OAuth headers through an HTTPS-only, no-redirect, resolve-once public-IPv4 DNS/IP-pinned transport; IPv6-only download hosts fail closed. Downloads accept only MP4 MIME, are streamed under a 256 MiB limit, require bounded `ftyp` evidence, and are atomically saved under `pi-xai-oauth/<session-hash>/videos/` with private `0700` directories and `0600` files. Signed URLs, request IDs, source data, prompts, credentials, and raw authenticated bodies are not returned or logged.

### `xai_text_to_speech`

Opt-in speech synthesis with a Grok voice. Enable it through `/xai-tools` first, then explicitly ask for spoken audio.

```json
{
  "text": "Build passed. [pause] Shipping to production now.",
  "voice": "eve",
  "language": "en",
  "format": "mp3",
  "speed": 1.1
}
```

Voices are `eve` (default, energetic), `ara` (warm), `rex` (confident), `sal` (balanced), and `leo` (authoritative). `language` is a BCP-47 code or `auto` (default); `format` is `mp3` (default) or `wav`; `speed` ranges from 0.7 to 1.5. Text is limited to 5,000 characters and may include xAI speech tags such as `[pause]`, `[laugh]`, or `<whisper>…</whisper>`.

The request goes to the pinned `https://api.x.ai/v1/tts` route without redirects and with a two-minute bound. The response must be audio, at most 32 MiB, and its leading bytes must match the requested MP3 or WAV container. Exactly one file is saved atomically under Pi's session directory at `pi-xai-oauth/<session-hash>/audio/` with private `0700` directories and `0600` files; the tool returns the path and size, never the audio bytes. Errors report the HTTP status only.

### `xai_transcribe_audio`

Opt-in speech-to-text for one audio file inside the current workspace. Enable it through `/xai-tools` first.

```json
{
  "path": "recordings/standup.m4a",
  "language": "en"
}
```

The file is resolved through realpath and must stay inside the workspace; symlink escapes, URLs, and outside paths are rejected. Files are limited to 20 MiB, and the container is identified from its bytes rather than its extension: WAV, MP3, FLAC, OGG/Opus, M4A/MP4, WebM, or AAC. Anything else is refused before any request. `language` is optional; when set, xAI returns written-form numbers, currencies, and units. The transcript is returned as text with the detected language and duration when xAI provides them; control characters are stripped.

### `xai_critique`

Opt-in structured critique for code, designs, writing, or ideas. Enable it through `/xai-tools` first.

```json
{
  "content": "function add(a,b){ return a-b }",
  "aspect": "code correctness"
}
```

### `xai_deep_research`

Opt-in research using the active xAI model plus native web and X search tools. Enable it through `/xai-tools` first.

```json
{
  "topic": "Recent xAI Responses API tool changes",
  "depth": "high"
}
```

> Each tool makes a separate request that can consume subscription allowances, credits or rate limits. OAuth Responses helpers use the session proxy. API-key helpers, image generation and editing, video creation and polling, and voice use the [pinned public API routes](compatibility/grok-build-wire-protocol.md#pinned-route-and-header-matrix). Temporary video downloads receive no bearer token. See [xAI pricing](https://docs.x.ai/developers/pricing).

---

## Quick Reference

| Action | Command |
| -------- | --------- |
| Install | `pi install npm:pi-xai-oauth` |
| One-command setup | `npx pi-xai-oauth` |
| Try ephemeral | `pi -e npm:pi-xai-oauth` |
| Authenticate (chat default) | Launch `pi`, run `/login xai` |
| Authenticate (optional package catalog) | Launch `pi`, run `/login xai-auth`, then choose browser (default) or device code |
| Update | `pi update npm:pi-xai-oauth` |
| Remove | `pi remove npm:pi-xai-oauth` |
| List packages | `pi list` |
| Select an OAuth model | `/model xai-auth/grok-4.6` (in TUI) |
| Set thinking level | `/thinking high` where available, or use Pi’s thinking shortcut |
| Show subscription usage | `/xai-usage` (unofficial, explicit request) |
| Export copyable usage CSV | `/xai-usage csv` (no automatic file writes) |
| Manage optional usage status | `/xai-usage status on\|off` (off by default) |
| Dictate a prompt with Grok voice | `/xai-voice [language] [live\|clip]`, Ctrl+Space, or F8 |
| Talk with Grok out loud | `/xai-talk [voice] [duplex] [context]` |
| Manage outbound xAI tools | `/xai-tools` (in TUI) |
| Recreate extension/catalog state | `/reload` (respects the 15-minute cache TTL) |

---

## Troubleshooting

### "Browser didn't open automatically"

pi runs `open <url>` on macOS / `xdg-open` on Linux to launch your default browser. If nothing happens:

- **Copy the URL** shown in the TUI and paste it into your preferred browser manually.
- The local callback server is still listening — once you authorize, the redirect will be caught even if the browser doesn't match.

### "Callback server didn't receive the redirect"

If localhost is blocked (VPN, Docker, remote SSH, WSL):

1. After authorizing in the browser, the page will show an error (can't reach localhost).
2. **Copy the complete URL** from the browser's address bar. It must include both `code` and the matching `state` query parameter.
3. **Paste it into the TUI's input field** that says "Paste redirect URL below."
4. pi verifies the state, exchanges the bound code with PKCE, validates the returned OIDC ID token, and then completes login.

Raw authorization-code-only input is intentionally rejected because it cannot prove which browser login attempt produced the code. If you already pasted a raw code, run `/login xai-auth` again and either choose **Device code login** or choose browser login and paste the complete redirect URL.

### "Device authorization expired or was denied"

Run `/login xai-auth` again and choose device login to request a new code. Codes are short-lived and polling stops at the server expiry (with a 15-minute hard cap). Pressing Escape cancels the wait; denial, expiry, cancellation, network failure, or malformed server data returns no new credential and does not remove the previous one.

### "Cannot find provider xai-auth"

Run `pi list` to verify the package is installed. If not:

```bash
pi install npm:pi-xai-oauth
```

Restart `pi` and open `/login` to look for the extension’s xAI OAuth entry. After signing in, run `pi --list-models xai-auth` from the shell to check available models.

### `422 "Failed to deserialize ... ModelInput"` with images

This means xAI rejected a multimodal Responses `input` shape. Use the latest package version and restart pi or run `/reload`. The provider normalizes validated, bounded workspace-local `.png`/`.jpg` paths into `data:image/...;base64,...` URLs, adds image `detail`, moves system/developer text to top-level `instructions`, and rewrites image-bearing tool results so `function_call_output.output` stays text-only (xAI rejects arrays there).

If you call `xai_generate_text` directly, `image_url` may be either:

- an `http(s)://...` URL
- a `data:image/png;base64,...` or `data:image/jpeg;base64,...` URL
- a workspace-contained `.png`, `.jpg`, or `.jpeg` path, including shell-escaped paths like `assets/My\\ Image.png` and in-workspace absolute or `file://` paths

### `500 "Auth context expired"` after screenshots

This xAI OAuth gateway error can be a misleading response to an oversized stateless Responses request, not an expired local token. The provider now omits consumed historical tool-result image binaries after a later assistant response and retains a text marker in their place. Current WebP/GIF inputs are transcoded first, since xAI accepts only PNG/JPEG; their headers must declare at most 12 megapixels, and each converted image is fitted to an equal share of the budget. Current PNG/JPEG inputs are resized with high-fidelity encoding when necessary and kept within a 3 MiB aggregate base64 transport budget before any xAI request is sent.

If an image cannot be decoded or compacted safely, the request fails locally with a clear image-budget error. Crop the screenshot or attach fewer current images; logging in again will not fix a payload-size failure.

### "Token expired / auth failed"

Tokens refresh automatically, but if something goes wrong:

```bash
pi
```

Then, in the pi TUI:

```text
/login xai-auth
```

To request a fresh grant, [decline credential reuse](#re-authenticating) when prompted.

### "No microphone recorder was found" or "recorded only silence"

`/xai-voice` needs a system recorder: on Linux install PipeWire (`pw-record`), PulseAudio utilities (`parec`), ALSA utilities (`arecord`), or SoX; on macOS install SoX or FFmpeg with Homebrew; elsewhere put `sox` on `PATH`. When a recorder exists but cannot open the microphone, the error lists each recorder's first diagnostic line.

A silent clip is never uploaded, and live dictation stops after ten seconds of pure silence. If the overlay says "live unavailable", Enter still works: the recording is uploaded once instead of streamed. On macOS, allow microphone access for your terminal in System Settings → Privacy & Security → Microphone and restart the terminal; on Windows check Settings → Privacy & security → Microphone; on Linux check the default input device and its level (`pavucontrol`, or `wpctl status` on PipeWire). If Ctrl+Space switches input sources on macOS, use F8 or `/xai-voice` instead.

### Grok voice chat is silent or keeps interrupting itself

`/xai-talk` needs both a microphone recorder and an audio player (see the tables above); the error names any that are missing. If Grok keeps stopping mid-sentence in `duplex` mode, its own voice is reaching the microphone — use headphones or run `/xai-talk` without `duplex`. If xAI refuses the session, check that the signed-in account includes Grok voice.

On Bluetooth headsets such as AirPods, using the headset's microphone switches it to a lower-quality, mono hands-free mode, so Grok sounds like a phone call and may play in only one earbud. Each reply opens playback after the microphone is on, so it still plays at the right speed. For full-quality stereo sound, pick your computer's built-in microphone as the input device (on macOS: System Settings → Sound → Input) and keep the headset as the output.

### "Does this need an xAI API key?"

**Not for the package-owned `xai-auth` provider.** It uses OAuth—the same authentication family as the official Grok CLI and chat interface—and does not expose an API-key chat provider. Responses requests for `xai-auth` use the OAuth session proxy.

The opt-in network tools can also run while Pi's built-in `xai` provider is active. Built-in SuperGrok/X Premium OAuth is tagged as a subscription session; a built-in xAI API key is tagged as `api-key` and sent only to the public `api.x.ai` route. `/xai-usage` remains OAuth-only and rejects API-key provenance.

Startup can use fresh Grok CLI credentials from `~/.grok/auth.json` for catalog discovery. During `/login xai-auth`, Pi asks before reusing them.

### "Why is a model missing or still cached?"

The xAI model list is entitlement-aware. If a model is missing, the authenticated `/models-v2` response did not include a usable OAuth Responses entry or a required entitlement source, or discovery fell back to the curated offline catalog. Run `/login xai-auth` to force an account-bound refresh. `/reload` reloads the extension but intentionally reuses a cache younger than 15 minutes; after the TTL it performs a bounded refresh. Known renames such as `grok-composer-2.5-fast` and `grok-build-latest` are advertised only as aliases of an already-entitled canonical model. The distinct `grok-4.3` request route is likewise advertised only when its independently verified OAuth entitlement source (`grok-4.5`) is present; none of these compatibility entries are persisted into the exact catalog cache.

A one-shot `pi --list-models` cannot refresh an already-expired pi-stored OAuth token before the model registry is bound. It can still use a fresh official Grok CLI bearer when available; otherwise it uses fresh cache or the curated fallback. Starting a normal session lets pi refresh its stored credential under the credential-store lock and then revalidate the catalog.

Do not add custom `xai-auth` entries to `~/.pi/agent/models.json`; that provider ID is owned by this extension. Pi can re-merge user-defined entries when an authenticated catalog is empty. The extension's input and transport guards still refuse any model absent from the active OAuth entitlement snapshot before an xAI request is sent, but such custom entries may remain visible in `/model` because pi exposes no extension API for removing disk-defined models from an otherwise empty provider.

### "What model am I using?"

In the pi TUI, the current model is shown in the status bar. You can also check with:

```
/model
```

### `Tool "xai_generate_text" conflicts with ...` or `pi list` shows duplicate copies

You have more than one copy of this extension installed. This commonly happens when updating from npm to a local checkout, or when switching between two local worktrees. pi refuses to load duplicate tool names.

Follow the [single-copy installation instructions](#installation) for your chosen distribution. Restart Pi and verify that `pi list` shows exactly one copy.

---

## Updating

```bash
pi update npm:pi-xai-oauth
```

This pulls the latest version from npm and updates your installed extension.

Version 1.7.4 requires aligned Pi runtime packages in `>=0.80.1 <0.85.0 || >=0.85.1 <0.88.0 || >=1.0.0 <1.8.0`, with exact packed-package validation at 0.80.1 and 1.7.0. It adds Pi 1.5, 1.6, and 1.7 support. It also fixes refreshed xAI catalogs being ignored by hosts that share one provider registry, WebP and GIF image inputs failing locally, inline-image errors being masked, and the removed-model switch warning naming the wrong model. Version 1.7.3 added Pi 1.3 and 1.4 support with no runtime changes. Version 1.7.1 keeps the Grok-native file tools from reaching files outside the workspace through Pi's path rewrites, stops setup from overwriting a `settings.json` saved with a UTF-8 byte order mark, stops a malformed login-callback request from crashing Pi, and fixes dictated and voice-chat transcripts being erased from Pi's TUI prompt when the voice overlay closed. Version 1.7.0 added Grok voice dictation (`/xai-voice`) and voice chat (`/xai-talk`) over xAI OAuth, opt-in text-to-speech and transcription tools, verified Grok 4.7 Fast metadata, and Pi 1.1 support. Voice features need a system microphone recorder, and `/xai-talk` also needs an audio player; see [Grok voice dictation](#grok-voice-dictation). Pi 0.85.0 and unreviewed 0.99 releases remain excluded, as described in [Pi Compatibility](#pi-compatibility). Both registries publish identical release contents apart from the scoped mirror's name/registry metadata. See [CHANGELOG.md](CHANGELOG.md) for the complete release notes. Update the registry distribution you installed; if you are testing a local checkout instead, reinstall dependencies with `npm ci` so devDependencies match the tested peer range.

```bash
pi remove npm:pi-xai-oauth && pi install .
```

If you previously installed a local checkout with `pi install .`, `pi update npm:pi-xai-oauth` will not replace that local copy. Run `pi list` and make sure only one `pi-xai-oauth` entry is installed. Remove duplicate npm/local/worktree copies before restarting pi.

---

## Uninstalling

```bash
pi remove npm:pi-xai-oauth
```

This removes the extension from pi's package list. Your stored OAuth tokens remain in pi's credential store.

---

## Agent Scaffolding

From the root of the project you want to document, run the following once.

```bash
npx pi-xai-oauth --scaffold
```

This creates missing `AGENTS.md` and `.scaffold/{plan,constraints,progress,context}.md` files in the current directory. It preserves existing files and skips Pi installation and settings changes. Add your project's verified commands and working examples. The notes are advisory and require manual updates.

In a checkout of this package, `npm run scaffold` targets the checkout itself. To test generation without changing your own notes, run `npm run test:unit -- tests/setup/scaffold.test.ts`.

---

## Development

This is a Pi extension and CLI. There is no development server. Use Node 24.8 or later in the 24.x line and the npm version pinned in [CI](.github/workflows/ci.yml). From a fresh checkout, use the committed npm lockfile.

```bash
git clone https://github.com/BlockedPath/pi-xai-oauth.git
cd pi-xai-oauth
npm ci --strict-peer-deps
npm test
npm run typecheck
E2E_TELEMETRY_DISABLED=1 npm run test:e2e
```

`npm test` runs policy checks, Vitest, the real Pi loader and isolated CLI update dispatch. The separate [RPC suite](tests/e2e/slash-commands.e2e.ts) starts a real Pi process in a temporary home and checks command registration and credential errors without a login, browser, microphone or model call.

| Goal | Command |
| --- | --- |
| Run one OAuth suite | `npm run test:unit -- tests/oauth/browser-login.test.ts` |
| Select a catalog regression | `npm run test:unit -- tests/catalog/cache.test.ts -t "invalidates stale entitlements"` |
| Watch tests or measure V8 coverage | `npm run test:watch` or `npm run test:coverage` |
| Check loading or CLI dispatch separately | `npm run test:loader` or `npm run test:cli` |
| Verify metadata, registry, tarball, mirror and unsupported peers | `npm run compatibility:check` |
| Install, test, run RPC and typecheck both exact packed Pi versions | `npm run compatibility:boundaries` |

Work on a feature branch. The checks above do not require installing this checkout into your Pi profile. For a manual installation, [keep only one copy](#installation).

### Subscription-only OAuth routing smoke test

This optional check makes live requests. Use an authorized subscription account without API-team credits or a configured spending limit. With one copy of the checkout installed, [sign in to `xai-auth`](#authentication), then list the available models.

```bash
pi --list-models xai-auth
```

For each entitled family you want to verify, substitute an ID from that list. For example, if Grok 4.6 is available, run the following from your shell.

```bash
pi -p --provider xai-auth --model grok-4.6 "Reply exactly: OAUTH_PROXY_OK"
```

Expect `OAUTH_PROXY_OK` without a credit or spending-limit error. To test the separate direct Responses helper, start `pi --provider xai-auth --model grok-4.6` with an entitled model. Enter these lines separately, using that same model ID.

```text
/xai-tools enable xai_generate_text
Use xai_generate_text with model grok-4.6 and prompt "Reply exactly: DIRECT_OAUTH_PROXY_OK".
```

Do not enable `xai_generate_image` for this smoke test. Image generation intentionally uses the direct public Images endpoint, is billed/limited separately, and is not evidence for subscription-only Responses routing. Never print or record OAuth tokens while testing.

### Project Structure

```text
pi-xai-oauth/
├── extensions/
│   ├── xai-oauth.ts          # Thin provider/tools entrypoint
│   └── xai/                  # Focused xAI domain modules
│       ├── abort.ts          # Shared AbortSignal and timeout helpers
│       ├── auth.ts           # Pi/Grok CLI credential reuse + token resolution
│       ├── bounded-body.ts   # Deadline- and size-bounded response reads
│       ├── catalog/          # Authenticated /models-v2 selection (index), codec, atomic LKG cache
│       ├── constants.ts      # URLs, OAuth constants, catalog bounds, defaults
│       ├── device-auth.ts    # Pinned device initiation + bounded cancellable polling
│       ├── image-edit.ts     # Bounded image-edit orchestration
│       ├── image-to-video.ts # Image-to-video create/poll orchestration
│       ├── images.ts         # Image-input normalization + inline transport budgets
│       ├── media/            # Strict media parsing, compression, paths, and storage
│       ├── models.ts         # Curated fallback/known metadata + compatibility helpers
│       ├── oauth.ts          # Browser/device selection, PKCE login, refresh, callbacks
│       ├── oauth-http.ts     # Bounded pinned browser OAuth JSON transport
│       ├── oidc.ts           # Pinned browser discovery/JWKS + ID-token validation
│       ├── responses/        # xAI request/stream helpers (index), payload + vision-input normalization, stream/redirect mechanics
│       ├── routing.ts        # Credential-aware Responses and Images endpoints
│       ├── text.ts           # Responses text and safe error/status extraction
│       ├── pi-host.ts        # Narrow structural views of Pi host surfaces
│       ├── tools/            # /xai-tools, custom tools, and Grok-native adapters
│       ├── usage.ts          # Explicit bounded /xai-usage command + status
│       ├── video-download.ts # DNS/IP-pinned MP4 download
│       ├── vision-routing.ts # Opt-in routing for text-only entitlements
│       ├── voice/            # /xai-voice dictation, /xai-talk voice chat, recorder/player, TTS/STT/realtime clients
│       └── wire.ts           # Route-aware headers, scrubbing, identity, safe errors
├── bin/
│   └── setup.js              # One-command setup (npx pi-xai-oauth)
├── compatibility/
│   ├── pi-versions.json      # Peer range plus exact minimum/latest CI policy
│   └── grok-build-wire-protocol.md # Pinned xAI route/header review
├── tests/                     # Focused typed Vitest domain suites
│   ├── e2e/                  # Offline Pi RPC fixture and slash-command tests
│   ├── usage/                # Subscription lookup, CSV and status
│   ├── videos/               # Creation, polling and download
│   ├── fixtures/              # Isolated ExtensionAPI, OAuth, fetch, model, and temp fixtures
│   ├── catalog/               # Normalization, authenticated fetch, and cache policy
│   ├── oauth/                 # Browser/device/OIDC/refresh/cancellation/AuthStorage
│   ├── provider/              # Registration, routing, credentials, lifecycle, and races
│   ├── responses/             # Payload, stream, error, routing, and image transport
│   ├── images/                # Codec budgets and Images tool behavior
│   ├── media/                 # Strict media/path/compression/storage primitives
│   ├── tools/                 # Network lifecycle, commands, custom tools, and Grok-native adapters
│   ├── voice/                 # Dictation, recorder, TTS/STT transport, and audio primitives
│   └── setup/                 # Installer/settings behavior
├── scripts/
│   ├── prepare-github-package.js   # Canonical tarball → scoped mirror staging
│   ├── run-compatibility-matrix.js # Clean packed exact-version test/e2e/typecheck runner
│   ├── verify-compatibility.js     # Range/lock/registry/pack/unsupported-peer checks
│   ├── verify-extension-loader.mjs # Small real Pi loader integration smoke
│   ├── verify-pi-cli.mjs # Real version + isolated self/extension update dispatch
│   └── verify-github-package.js    # Scoped mirror metadata/content parity
├── .github/workflows/
│   ├── ci.yml                # PR/main policy and exact Pi boundary matrix
│   └── publish.yml           # Tag-gated npmjs + GitHub Packages publishing
├── docs/
│   ├── decisions/            # Package-scope and constrained-sampling ADRs
│   ├── bridge-xai-tools.md   # xAI tools menu bridge protocol v1
│   └── model-input-modalities.md
├── e2e.config.ts             # Tools-only RPC target
├── vitest.config.mts         # Node isolation and measured V8 coverage floors
├── .scaffold/                # Persistent agent state (plan, progress, etc.)
├── AGENTS.md                 # AI agent operations manual
├── package.json
├── tsconfig.json
└── README.md
```

### Compatibility updates and publishing

Follow the [Pi compatibility review](CONTRIBUTING.md#pi-compatibility-and-release-changes) before changing [the version policy](compatibility/pi-versions.json). The [release checklist](RELEASING.md) covers versioning, validation, tagging and publication to both registries through [the release workflow](.github/workflows/publish.yml).

---

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for bug reports, pull requests and review requirements.

---
*Powered by Grok 4.6 — flagship reasoning, agentic coding, and the full xAI API.*
