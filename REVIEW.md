# Review instructions

Failure in this repo means a user's xAI credentials leak, or their requests go
to an endpoint or billing route they didn't choose. That's always Important.

- A claim about behavior needs a file and a line as evidence.
- If a bug is part of a pattern, say so, so every case gets fixed.
- When `oauth.ts`, `device-auth.ts`, `oidc.ts`, `routing.ts` or `wire.ts` changes,
  check that endpoints stay pinned, state and nonce are still validated, and no
  token, code or raw response body can reach a log or an error message.
- Treat a change to `.github/`, `.claude/`, `scripts/` or test expectations as
  Important if it makes a check easier to pass.
- Skip the lockfile and anything CI already checks.
- Style and naming are a Nit. Report five of those at most.
