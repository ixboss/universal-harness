<div align="center">
  <img src="assets/social-preview.svg" alt="Universal Harness — Portable USB and Encrypted Android LAN Runtime for Local AI CLIs" width="860" />

  <p>
    <img alt="version" src="https://img.shields.io/badge/version-1.0.0-22c55e?style=flat-square" />
    <img alt="license" src="https://img.shields.io/badge/license-MIT-22c55e?style=flat-square" />
    <img alt="tests" src="https://img.shields.io/badge/tests-275%20passing-22c55e?style=flat-square" />
    <img alt="platforms" src="https://img.shields.io/badge/platforms-Windows%20%7C%20Linux%20%7C%20macOS%20%7C%20Android-0ea5e9?style=flat-square" />
    <img alt="no cloud" src="https://img.shields.io/badge/cloud-not%20required-64748b?style=flat-square" />
  </p>

  <p>
    <a href="https://ixboss.vercel.app/?project=universal-harness"><strong>Portfolio Case Study</strong></a>
    &nbsp;&middot;&nbsp;
    <a href="https://github.com/ixboss/universal-harness/releases/tag/v1.0.0"><strong>v1.0.0 Release</strong></a>
    &nbsp;&middot;&nbsp;
    <a href="https://github.com/ixboss/universal-harness/releases"><strong>All Releases</strong></a>
  </p>
</div>

# Universal Harness

**Universal Harness** is a portable, cross-platform infrastructure layer that runs AI coding
harnesses anywhere — a USB stick, a desktop, or an Android phone — and controls them from another
machine over the local network with zero cloud dependency. It ships a **Multi-Harness adapter
registry** (**OpenAI Codex CLI**, **OpenCode**, **Claude Code**, **Gemini CLI**, DeepSeek dsh,
OmniRoute, and any OpenAI-compatible local gateway), a **Dual-Mode Android app** (LAN Remote
Controller + Standalone On-Device Server), and ready-made **portable USB bundles**.

## Direct Downloads (v1.0.0)

| Target | Bundle | Direct Download |
|---|---|---|
| **Android (arm64)** | Dual-Mode APK (LAN Remote + On-Device Server) | [UniversalHarness-v1.0.0-android.apk](https://github.com/ixboss/universal-harness/releases/download/v1.0.0/UniversalHarness-v1.0.0-android.apk) |
| **Windows (x64)** | Portable USB bundle (`zip`) | [UniversalHarness-v1.0.0-usb-win-x64.zip](https://github.com/ixboss/universal-harness/releases/download/v1.0.0/UniversalHarness-v1.0.0-usb-win-x64.zip) |
| **Linux (x64)** | Portable USB bundle (`tar.gz`) | [UniversalHarness-v1.0.0-usb-linux-x64.tar.gz](https://github.com/ixboss/universal-harness/releases/download/v1.0.0/UniversalHarness-v1.0.0-usb-linux-x64.tar.gz) |
| **macOS (arm64)** | Portable USB bundle (`tar.gz`) | [UniversalHarness-v1.0.0-usb-macos-arm64.tar.gz](https://github.com/ixboss/universal-harness/releases/download/v1.0.0/UniversalHarness-v1.0.0-usb-macos-arm64.tar.gz) |
| **Universal USB** | All 3 desktop runtimes + launchers (`zip`) | [UniversalHarness-v1.0.0-usb-universal.zip](https://github.com/ixboss/universal-harness/releases/download/v1.0.0/UniversalHarness-v1.0.0-usb-universal.zip) |
| **Checksums** | SHA-256 verification manifest | [SHA256SUMS.txt](https://github.com/ixboss/universal-harness/releases/download/v1.0.0/SHA256SUMS.txt) |

## Quick start

```bash
git clone https://github.com/ixboss/universal-harness.git
cd universal-harness

./bin/UniversalHarness.cmd      # Windows   (use ./bin/UniversalHarness.sh on Linux/macOS)
uh setup                        # download + verify the pinned runtime and dsh
uh doctor                       # check this machine
uh exec "summarise the README"  # one-shot prompt through the pinned dsh
```

No system Node, npm, Python or Git is required — the launcher runs the *bundled* runtime. Move
the whole folder to a USB stick and it keeps working.

**Move a workspace between machines** (Phase 5):

```bash
uh export --out ./backup.uhbundle      # metadata-only, checksummed directory bundle
uh export verify ./backup.uhbundle     # verify before trusting it
uh import --bundle ./backup.uhbundle   # verify-then-commit; never overwrites
```

> **Status: v1.0.0 shipped.** Includes the portable desktop core, Multi-Harness adapter registry
> with launch-time resilience chains, Universal Protocol v1 node server over TLS with Ed25519
> identity-bound pairing, Dual-Mode Android app (LAN Remote Controller + Standalone On-Device
> Server), ready-made portable USB bundles, and checksummed workspace export/import
> ([ADR-011](docs/adr/ADR-011-workspace-bundles.md)). Automated suites pass across the CI matrix
> (`ubuntu`/`windows`/`macos` × Node 20/22/24) plus the Android JVM suite (270/270). Platform
> verification evidence is recorded in [docs/COMPATIBILITY.md](docs/COMPATIBILITY.md); future
> roadmap items live in [docs/ROADMAP.md](docs/ROADMAP.md).

## Multi-Harness adapters

The harness engine is pluggable — `uh serve`, `uh exec` and the Android controller all select
an adapter from the registry in `core/adapter/registry.mjs`:

| Adapter | Transport | Typical use |
|---|---|---|
| `deepseek` | `@deepseek-ai/dsh` stdio JSON-RPC | the original, hash-pinned dsh SDK harness |
| `omniroute` | OpenAI-compatible HTTP + SSE | a local multi-account OmniRoute router/gateway |
| `openai-compatible` | OpenAI-compatible HTTP + SSE | any local router: llama.cpp server, LM Studio, Ollama `/v1`, vLLM |
| `codex` | CLI process (`codex exec --json`) | OpenAI Codex CLI (streaming JSONL) |
| `opencode` | CLI process (`opencode run`) | OpenCode CLI |
| `claude-code` | CLI process (stream JSON) | the Claude Code CLI |
| `gemini-cli` | CLI process | the Gemini CLI |

Select the active harness three ways (in precedence order):

```bash
uh serve --adapter codex                # 1. CLI flag (OpenAI Codex CLI over TLS/LAN)
UH_ADAPTER=opencode uh serve            # 2. environment variable
uh config set adapter.harness codex     # 3. portable config (no hand-editing JSON)
```

`uh adapters` lists the registered adapters and the active one. Per-adapter settings are managed
with `uh config` (`adapter.codex.command`, `adapter.opencode.command`, `adapter.omniroute.baseUrl`, …) with
`UH_CODEX_*` / `UH_OPENCODE_*` / `UH_OMNIROUTE_*` / `UH_OPENAI_*` / `UH_CLAUDE_*` / `UH_GEMINI_*` environment overrides. API keys
are never stored in the portable config: point `adapter.<name>.apiKeyRef` at a name in the OS
secure store, or use environment variables.

### Resilience chain

One dead gateway does not kill the node. Configure launch-time fallbacks and a task that cannot
reach the primary adapter transparently runs on the next one:

```bash
uh config set adapter.harnessChain '["deepseek","omniroute"]'
uh serve --adapter deepseek     # if dsh cannot start, tasks fall through to omniroute
```

The node logs which adapter served each task; `uh connect status` (or `node.status` over the
protocol) reports the active adapter and the configured chain. With no chain configured,
launch failure fails the task — exactly as before, just logged clearly.

## Dual-Mode Android app

The Android app runs in either of two first-class modes, chosen from the switcher at the top of
the app and persisted on the device:

- **Mode 1 — LAN Remote Controller**: connect over Wi-Fi/LAN to a Universal Harness node running
  on a PC, laptop or USB stick (`uh serve --listen tls://0.0.0.0:7437`). Paste the pairing
  payload from `uh pair --endpoint https://<host>:<port>` once; the app then authenticates with
  its own Ed25519 device key over TLS with the pinned certificate fingerprint. Sessions can be
  listed/created and tasks started and observed remotely — with **zero local rootfs
  requirement** in this mode.
- **Mode 2 — Standalone On-Device Server**: the embedded Node.js/PRoot harness runtime runs
  directly on the phone as a foreground service (`NodeServerService`, advertised over
  mDNS/NSD). The phone is a self-contained portable server; other machines on the LAN pair
  with it via `uh pair` + `uh connect`, or another phone in LAN Remote mode.

## USB flash drive setup

Build a ready-to-run portable bundle (Node runtimes are downloaded and SHA-256 verified against
`manifests/runtime.manifest.json`, then staged into the bundle):

```bash
node scripts/build-desktop.mjs --all --out dist   # win-x64 + linux-x64 + macos-arm64 + universal
node scripts/publish-release.mjs --out dist       # SHA256SUMS.txt (+ --publish → GitHub Release)
```

This produces `UniversalHarness-<version>-usb-<target>.zip|.tar.gz` plus a
`UniversalHarness-<version>-usb-universal.zip` carrying **all three runtimes and all three
desktop launchers** — one stick starts on any OS. Copy the folder to a USB stick and
double-click the launcher for the machine you are sitting at:

| Platform | Launcher |
|---|---|
| Windows | `desktop/windows/UniversalHarness.bat` |
| Linux | `desktop/linux/UniversalHarness.sh` |
| macOS | `desktop/macos/UniversalHarness.command` |

Each launcher resolves the portable root from its own location, starts
`uh serve --listen tls://0.0.0.0:7437`, and prints the LAN addresses a controller can pair
with. `data/` and `logs/` exist out of the box, so first launch never hits
`UH_ROOT_NOT_FOUND` (exit 12). Release automation lives in
[.github/workflows/release.yml](.github/workflows/release.yml); CI in
[.github/workflows/ci.yml](.github/workflows/ci.yml).

## What Universal Harness is

```
Universal Harness = Portable Environment
                   + Execution Nodes
                   + DeepSeek Harness Adapter
                   + Universal Protocol
                   + Portable State / Migration
                   + Security
                   + Remote Control
                   + Recovery
```

**What it is not:** a replacement for DeepSeek Harness. The upstream Harness is the actual
AI/execution layer — always unmodified, always driven through an adapter
([ADR-001](docs/adr/ADR-001-deepseek-harness-engine.md)).

## Execution nodes vs. control clients

| Platform | Architecture | Role |
|---|---|---|
| Windows | x64 | **Execution node** — runs the Harness locally |
| Linux | x64 | **Execution node** |
| macOS | Apple Silicon (arm64) | **Execution node** |
| Android | arm64 | **Execution node** (PRoot Linux userspace) |

The controller surface is the `uh connect` CLI and the `core/client` library; it runs on the
desktop platforms and drives a node over the LAN. iPhone/iPad are **out of product scope**
([ADR-010](docs/adr/ADR-010-iphone-ipad-retired.md)).

## Key properties

- **Truly portable** — relative paths only, no system Node/pnpm/Python/Git dependency, no
  registry installs, no symlinks (exFAT-safe). Move the folder between Windows, Linux, and
  macOS; projects, sessions, and settings travel with it.
- **Portable workspaces** — projects live in `data/projects/` by default; external projects are
  supported and marked offline rather than corrupted when unavailable.
- **Session migration** — host-specific paths are rewritten when crossing platforms;
  conversation content is never rewritten; backups precede every destructive change.
- **Node-authoritative tasks** — a task keeps running when the controller disconnects; missed
  events are replayed on reconnect ([ADR-005](docs/adr/ADR-005-node-authoritative-state.md)).
- **LAN-first, offline-capable** — mDNS discovery, QR pairing, encrypted authenticated
  transport. Pairing binds the node's cryptographic identity into the QR payload, so a stolen
  pairing token cannot be replayed by a different peer ([ADR-007](docs/adr/ADR-007-security-and-pairing.md)).
  No account, no relay, no hosted database ([ADR-006](docs/adr/ADR-006-lan-first-protocol.md)).
- **Crash-consistent tasks** — task-state transitions and durable events commit atomically;
  eventId gaps are expected, replay is cursor-based, and snapshot fallback means a client can
  never permanently infer a false task state ([ADR-005](docs/adr/ADR-005-node-authoritative-state.md)).
- **Safe updates** — wrapper / Harness / runtime / toolchain update independently, staged and
  verified before activation, with rollback ([ADR-008](docs/adr/ADR-008-update-and-rollback.md)).
- **Credentials never plaintext** — even though the workspace is portable
  ([ADR-007](docs/adr/ADR-007-security-and-pairing.md)).

## Repository layout

```
universal-harness/
├── docs/                   AUDIT, ARCHITECTURE, REUSE-MAP, PROTOCOL, COMPATIBILITY,
│                           ROADMAP, TESTING, RISK-REGISTER, adr/ADR-001..010
├── bin/                     uh.mjs CLI + UniversalHarness.cmd / .sh launcher shims
├── manifests/               runtime.manifest.json — pinned Node + dsh with hashes
├── core/                    runtime manager, SDK adapter, workspace/sessions,
│   ├── platform/            platform/arch detection and supported targets
│   ├── paths/               portable root discovery + portable/device path split
│   ├── integrity/           SHA-256 verification, timing-safe comparison
│   ├── errors/              stable error codes, redaction, safe context
│   ├── logging/             redacted JSONL logger
│   ├── runtime/             manifest load/validate, status, download+verify+install
│   ├── adapter/             dsh SDK JSON-RPC adapter (the only dsh seam)
│   ├── workspace/           workspace registry + project index
│   ├── sessions/            dsh session discovery, replay, UH session index
│   ├── migration/           workspace move detection + recorded-root migration
│   ├── backup/              backup/restore with per-file checksums
│   ├── config/              portable config + device-local secret routing
│   ├── secrets/             secure storage (Windows DPAPI; explicit fail elsewhere)
│   ├── shutdown/            idempotent safe-shutdown manager + signal hooks
│   ├── diagnostics/         doctor checks with Expected/Actual/Action reporting
│   ├── cli/                 CLI modes (setup/doctor/smoke/exec) + metadata commands
│   ├── protocol/            Universal Protocol message handling (Phase 2)
│   ├── portable/            atomic write, advisory workspace lock, path guards (Phase 5 S1)
│   ├── bundle/              workspace export/import bundles (Phase 5 S2–S3, ADR-011)
│   ├── update/              staged update/rollback (Phase 6)
│   └── server/              execution-node server (Phase 2)
├── desktop/                 launcher + per-platform entry scripts (windows/linux/macos)
├── android/                 Android execution node (Phase 3: adapted Mobile-Harness)
├── scripts/                 build-desktop / verify-licenses / diagnose-ci / publish-release
├── .github/workflows/       CI + automated v* release pipeline
├── shared/protocol/         machine-readable protocol contract (JSON Schema)
├── tests/                   automated suite (255 tests) + protocol validators
└── third_party/             vendored components (with their LICENSE files)
```

The *portable distribution layout* (what ends up on the USB stick) is defined in
[docs/ARCHITECTURE.md §2](docs/ARCHITECTURE.md#2-portable-distribution-layout).

## Phase 1 — what is implemented

Implemented and automated-tested (the full suite is now 255 tests — see [docs/TESTING.md](docs/TESTING.md)):

- **Bundled runtime** — Node v24.21.0 per platform, downloaded from nodejs.org with SHA-256
  verified *before* unpacking, and a whole-tree hash recorded on install so tampering is
  detectable later. No system Node/npm/Python/Git is required.
- **Pinned dsh** — `@deepseek-ai/dsh` 0.2.0-rc.2 installed through the bundled npm with an exact
  pin; integrity recorded from the lockfile. dsh is spawned **unmodified** — never forked,
  never patched ([ADR-001](docs/adr/ADR-001-deepseek-harness-engine.md)).
- **SDK adapter** — the only seam to dsh: newline-delimited JSON-RPC over stdio against
  `dsh --profile sdk` (`initialize` / `session/prompt` / `shutdown` + `session.event`,
  `session.status`, `subagent.*` notifications). Locates, verifies, launches, initializes, sends
  prompts, streams events, terminates with bounded escalation, recovers, and reports exit codes
  and stderr. Non-protocol output on stdout is tolerated, never crashing the pump.
- **Process lifecycle** — startup/init timeouts, graceful `shutdown` with a natural-exit grace
  window before signal escalation, bounded SIGTERM→SIGKILL fallback, exit-code capture, and
  tree-wide kill so no orphaned dsh processes survive.
- **Portable state** — `data/{projects,sessions,config,workspace,backups,logs}` + `manifests/` +
  `diagnostics/`; relative paths only; workspace registry + project index; session discovery and
  replay reading dsh's own persistence format (plain JSONL and concatenated Zstd frames).
- **Migration foundation** — a moved workspace is detected, recorded roots rewritten, a backup is
  taken first, and history is retained.
- **Security model, desktop portion** — stable error codes with actionable guidance; log and
  diagnostics redaction; credentials routed to device-local secure storage (Windows DPAPI) and
  **never** written as plaintext into the portable tree; on platforms without secure storage the
  write **fails explicitly** rather than degrading to plaintext.
- **Doctor** — machine-readable diagnostics with Expected/Actual/Action per failed check,
  including a live launch/initialize/shutdown execution probe and a plaintext-secret scan.
- **Safe shutdown** — idempotent shutdown manager with an ordered phase sequence and signal hooks.
- **Launcher** — `bin/UniversalHarness.cmd` / `.sh` shims that exec the *bundled* node, and the
  `uh` CLI (`setup`, `doctor`, `runtime`, `workspace`, `session`, `migrate`, `backup`, `restore`,
  `exec`, `smoke`, `version`).

Not in Phase 1 scope (by the brief's strict boundary): Android, PRoot, LAN discovery,
pairing, the Universal Protocol server, remote control, cloud backend, event sync, distributed
orchestration, Mobile-Harness import, and any dsh fork — none of these are implemented.

## Phase 5 — portable workspace bundles

Move a workspace between machines without a cloud account:

- **`uh export --out <dir>`** writes a versioned, self-describing, checksummed **directory**
  bundle ([ADR-011](docs/adr/ADR-011-workspace-bundles.md)). Metadata only by default (workspace
  identity, registry, config, session index, migration history, project markers);
  `--include-projects` adds project source trees.
- **`uh import --bundle <dir>`** is **verify-then-commit**: every entry's SHA-256 and the
  manifest checksum are checked before anything is written, and a bundle may only carry an
  allowlisted set of paths. It **never overwrites** — a target that already differs aborts the
  whole import with a per-file report (`IMPORT_CONFLICT`); identical files are skipped, so
  re-importing is idempotent.
- **`uh export verify <dir>`** checks a bundle and writes nothing.

Nothing device-local, secret, regenerable or node-owned ever travels: no secrets, no logs, no
runtime, no event log, no nested backups. An absolute source path never travels either — the
recorded root is re-derived on the importing machine. Both commands hold the advisory workspace
lock, so two Universal Harness commands never mutate one workspace at once.

## Troubleshooting

| Symptom | Cause & fix |
|---|---|
| `UH_ROOT_NOT_FOUND` (exit 12) | You are outside a Universal Harness folder. `cd` into the portable root, or `set UH_ROOT=<path>`. On a fresh USB bundle `data/` already exists — do not delete it. |
| `runtime ... missing` / `uh exec` says `DSH_MISSING` | The pinned runtime is not installed yet: run `uh setup` (downloads + hash-verifies Node and dsh from the manifest). |
| `RUNTIME_HASH_MISMATCH` | The bundled Node tree changed after install. Never a silent pass — delete `runtime/node` and re-run `uh setup`. |
| `uh serve` prints nothing on stdout | By design: stdout is the protocol stream. Diagnostics go to stderr and `data/logs/uh.log`. Pipe stdout only into protocol-aware clients. |
| Adapter "unreachable"/"did not answer" | Start the local router/gateway first, then check `uh config get adapter.omniroute.baseUrl` (OmniRoute default `http://127.0.0.1:8090/v1`, OpenAI-compatible default `http://127.0.0.1:11434/v1`). API keys: `UH_OMNIROUTE_API_KEY` env or `uh config set adapter.omniroute.apiKeyRef <store-name>`. |
| `uh connect` → `NODE_CERTIFICATE_MISMATCH` | The pinned fingerprint does not match the node. Re-mint with `uh pair --endpoint https://<host>:<port>` and paste the fresh payload (token + pin + identity) into the controller. |
| Android LAN Remote: "not paired yet" | First connection needs the full pairing payload JSON, not just the token. Paste everything `uh pair` printed. |
| Android "Node is starting…" stuck | First on-device start stages the JS + rootfs (can take a minute). Check the notification; if it says *failed*, wipe app data and retry, or plug the phone into power — Android may defer background work. |
| Two machines claim the same workspace | The advisory workspace lock fails closed (`WORKSPACE_LOCKED`). Close the other harness instance; the lock is reclaimed only after a verified reboot/PID-reuse. |
| Moved the USB drive to another PC | `uh migrate check` then `uh migrate apply` — a backup is taken before any recorded path is rewritten. |

Doctor remains the deep gate: `uh doctor` reports Expected/Actual/Action for every failed check
and writes a JSON report under `diagnostics/`.

## Verification levels (never blurred)

| Level | Meaning |
|---|---|
| **planned** | described in documents only |
| **source-level evidence** | read directly from upstream source (AUDIT.md) |
| **automated-tested** | executed in the test suite against fixtures |
| **real-platform verified** | the mandated full-chain smoke test passed on a real platform |

Windows x64 is **not** marked fully verified: the real full chain was executed end to end on this
Windows 11 x64 host (14/15 stages pass), but stage 10 (model completion) could not complete
because the only available provider credential returns `Insufficient Balance (code QUOTA)` — a
provider-account limitation, not a defect in the portable chain. That is reported as a failure,
not papered over. Linux x64 and macOS are **NOT TESTED** — no Linux or macOS host is available
(macOS Apple Silicon remains architecturally supported and explicitly unverified, which the
brief accepts).

## Phase 0 documents

- [docs/AUDIT.md](docs/AUDIT.md) — source-verified audit of Deepseek-Harness-Portable,
  Mobile-Harness, and upstream DeepSeek Harness, including the licensing finding that forces
  clean-room reimplementation of the desktop wrapper.
- [docs/REUSE-MAP.md](docs/REUSE-MAP.md) — REUSE / ADAPT / REIMPLEMENT / DO NOT USE
  classification of every major component, with rationale.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — target architecture, state model, security
  model, recovery and update models.
- [docs/PROTOCOL.md](docs/PROTOCOL.md) + [shared/protocol/](shared/protocol/) — Universal
  Protocol v1, prose + machine-readable JSON Schema.
- [docs/COMPATIBILITY.md](docs/COMPATIBILITY.md) — platform matrix. Nothing is marked
  "Verified" without evidence.
- [docs/RISK-REGISTER.md](docs/RISK-REGISTER.md) — risks, mitigations, and open items.
- [docs/ROADMAP.md](docs/ROADMAP.md) — implementation phases and the Phase 0 completion gate.
- [docs/TESTING.md](docs/TESTING.md) — test strategy and matrix.

## License

New code authored for Universal Harness: **MIT** (see [LICENSE](LICENSE)).

Bundled third-party components — including but not limited to DeepSeek Harness (`dsh`, MIT),
Node.js, PRoot, talloc, libandroid-shmem, and the Mobile-Harness-derived Android node — carry
their own licenses, recorded with evidence in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Deepseek-Harness-Portable (techjarves) is used **as a design reference only**: it carries no
license, so none of its source code is copied into this project. See
[docs/AUDIT.md §3](docs/AUDIT.md#3-deepseek-harness-portable-repo-a--design-reference-only).
