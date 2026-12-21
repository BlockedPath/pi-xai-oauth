---
name: verify
description: Check a change to pi-xai-oauth by running the extension in a real, isolated Pi process. Use after changing extensions/ or bin/setup.js, before committing.
---

# Verify a change in real Pi

There is no app server. The extension runs inside Pi, so checking a change means
starting Pi with this checkout loaded and using the command that changed.
Everything here works from a fresh clone, without a screen, login or microphone.

## 1. Install

```bash
[ -d node_modules ] || npm ci --strict-peer-deps --no-audit --no-fund
```

## 2. Run the command that changed

Pi's RPC mode reads one JSON request per line. The temporary home keeps real Pi
settings and xAI credentials out of the session, because a leaked login would
turn this into a live, billed request.

```bash
T="$(mktemp -d)"
{ printf '%s\n' \
    '{"id":"1","type":"get_commands"}' \
    '{"id":"2","type":"prompt","message":"/xai-usage"}'
  sleep 10
} | env HOME="$T" USERPROFILE="$T" PI_CODING_AGENT_DIR="$T/.pi/agent" \
      PI_OFFLINE=1 PI_SKIP_VERSION_CHECK=1 XAI_API_KEY= \
      node_modules/.bin/pi --mode rpc --no-session --no-extensions \
      -e "$PWD/extensions/xai-oauth.ts"
rm -rf "$T"
```

Replace `/xai-usage` with the command you changed. Expect `xai-talk`, `xai-tools`,
`xai-usage` and `xai-voice` in the first response, and a `notify` record of type
`error` that asks for credentials. That second part is the case that should fail:
without a login, no command may reach the network.

For `bin/setup.js`, scaffold into an empty folder instead. Plain
`npm run setup` changes the real Pi installation, so don't use it here.

```bash
T="$(mktemp -d)"; R="$PWD"; (cd "$T" && HOME="$T" node "$R/bin/setup.js" --scaffold --yes && ls -A); rm -rf "$T"
```

## 3. Cover what needs a login

Behavior behind a login (OAuth, catalog, streaming, usage, voice) can't be run
live here. Run the matching suite from the "Working examples" table in
`AGENTS.md`, and add a case that should fail, such as a mismatched state or an
oversized response. Say in your report that it was tested against fixtures.

## 4. Report

Show the command you ran and its output, including the failing case. Then run
`bash scripts/check.sh`.
