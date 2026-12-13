# AGENTS.md — Universal Harness

Concise operating rules for OpenAI Codex and automated coding agents contributing to this repository.

## Architecture Overview
- `bin/uh.mjs` — CLI entrypoint (`uh setup`, `uh doctor`, `uh exec`, `uh serve`, `uh adapters`, `uh export`, `uh import`).
- `core/adapter/registry.mjs` — Multi-Harness adapter registry (`deepseek`, `omniroute`, `openai-compatible`, `claude-code`, `gemini-cli`, `codex`, `opencode`) + resilience chain.
- `core/protocol/`, `core/server/`, `core/security/` — Universal Protocol v1 (NDJSON over TLS) with Ed25519 identity-bound pairing.
- `core/config/`, `core/bundle/` — Portable config and checksummed `.uhbundle` workspace export/import (ADR-011).
- `android/` — Dual-Mode Android app (LAN Remote Controller + Standalone On-Device Server).
- `docs/adr/` — Architecture Decision Records (`ADR-001` through `ADR-011`).

## Verification Commands
Run these before opening or approving any pull request:
```bash
npm test              # Node native test runner across tests/
npm run lint          # ESLint across core, bin, scripts, tests
npm run typecheck     # TypeScript checkJs / d.ts verification
npm run format:check  # Prettier formatting check
```

## Security & Maintainer Invariants
- Never spawn child processes with `shell: true`; use `spawn(..., { shell: false })` and `shellWords()` for user-configured argument lists.
- Never store API keys or private TLS material in portable config (`data/config/config.json`) or `.uhbundle` exports.
- Reject leading-dash prompts in `arg` prompt mode to prevent flag injection into external CLIs (`promptMode: 'stdin'` is required for untrusted leading-dash inputs).
- Keep all adapters conforming to the shared contract: `{ launch, initialize, prompt, cancel, shutdown, close, on, exited, pid, timeouts, report }`.
- Update `docs/THREAT-MODEL.md`, `CHANGELOG.md`, and unit tests in `tests/` whenever adding a new adapter or protocol message.
