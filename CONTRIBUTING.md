# Contributing to pi-xai-oauth

Thank you for your interest in contributing to **pi-xai-oauth**! This guide will help you get started.

## Code of Conduct

This project and everyone participating in it is governed by the [Code of Conduct](CODE_OF_CONDUCT.md). By participating, you are expected to uphold this code. Please report unacceptable behavior to the maintainers.

## How Can I Contribute?

### Reporting Bugs

Before creating bug reports, please check the existing issues to avoid duplicates. When you create a bug report, please include as many details as possible:

- **Use a clear and descriptive title**
- **Describe the exact steps to reproduce the behavior**
- **Provide specific examples to demonstrate the steps**
- **Describe the behavior you observed after following the steps**
- **Explain which behavior you expected to see instead and why**
- **Include screenshots if possible**

### Suggesting Enhancements

Enhancement suggestions are tracked as GitHub issues. When creating an enhancement suggestion, please include:

- **Use a clear and descriptive title**
- **Provide a step-by-step description of the suggested enhancement**
- **Provide specific examples to demonstrate the steps**
- **Describe the current behavior and explain the expected behavior**
- **Explain why this would be useful to most users**

### Pull Requests

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add some amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

### Development Setup

Follow [Development](README.md#development) for the CI toolchain, locked install, focused Vitest suites and isolated Pi RPC tests. Run commands from the checkout root. Use [Installation](README.md#installation) only if you want to change your local Pi installation.

## Pi Compatibility and Release Changes

Maintainers should follow the exact dual-registry checklist in [`RELEASING.md`](RELEASING.md) for every release.

The compatibility contract lives in `compatibility/pi-versions.json`. Both Pi peer ranges must remain aligned, normal development dependencies must be exact at the policy's `latest` release, and CI derives its two exact matrix cells from that policy. Each release keeps npmjs `pi-xai-oauth` canonical and derives the GitHub Packages mirror `@blockedpath/pi-xai-oauth` from that exact tarball; `node scripts/verify-github-package.js` checks version, repository, peer, setup-name, and file-path parity.

To evaluate a future Pi release without advertising it prematurely:

```bash
node scripts/run-compatibility-matrix.js X.Y.Z --candidate
```

This changes metadata only inside a temporary extracted tarball. For a patch inside the allowed line, update the policy `latest`, both exact Pi dev dependencies, and `package-lock.json` only after the candidate passes. For a new pre-1.0 minor, keep the existing upper bound during evaluation and widen it only after the exact candidate passes the full packed tests, offline RPC suite, typecheck and independent review. Record any supported range or endpoint change in CHANGELOG.md. Preserve explicit exclusions and negative peer fixtures. Do not widen support on the strength of a lockfile update or typecheck alone. If the minimum changes, test the immediately previous published release as unsupported and document the support break.

The xAI wire contract has an independent review process in [`compatibility/grok-build-wire-protocol.md`](compatibility/grok-build-wire-protocol.md). Pin an immutable upstream Grok Build commit, trace header/ID ownership from source, preserve the package's truthful identity and pinned routes, update request-shape/privacy tests, and never copy an official client version merely to bypass a gate. Encrypted reasoning changes must preserve the documented opaque replay, route/model isolation, local-session privacy, and redacted terminal-error contract.

For dependency and compatibility PRs, run the [release checks](RELEASING.md#1-prepare-the-release-on-a-branch). Skip the version bump unless preparing a release.

Do not use `--legacy-peer-deps` or `--force` for supported-version validation. The verifier uses `--force` only inside temporary negative fixtures to prove npm emits peer warnings for unsupported hosts.

## Style Guidelines

- Use TypeScript strict mode
- Prefer async/await for OAuth and API calls
- Add JSDoc for all exported functions
- Keep OAuth callback server minimal and secure
- Never log sensitive tokens

## Commit Messages

We follow conventional commits:

- `feat:` for new features
- `fix:` for bug fixes
- `docs:` for documentation changes
- `refactor:` for code refactoring
- `test:` for adding tests
- `chore:` for maintenance tasks

## Questions?

Feel free to open an issue with the label `question` if you have any questions about contributing.

Thank you for contributing! 🚀
