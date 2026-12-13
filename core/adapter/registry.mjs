// Multi-Harness Adapter Registry (Phase 1 expansion).
//
// Until now the only harness adapter was the dsh SDK adapter in mod.mjs. This
// registry turns the adapter seam into a pluggable choice of harness backends:
//
//   deepseek           the original `dsh --profile sdk` stdio JSON-RPC adapter
//                      (mod.mjs, untouched)
//   omniroute          any OpenAI-compatible local router/gateway (defaults to
//                      a local OmniRoute gateway over HTTP + SSE)
//   openai-compatible  the same HTTP/SSE transport with neutral defaults, for
//                      any local router (llama.cpp server, LM Studio, Ollama
//                      with /v1, vLLM, …)
//   codex              the OpenAI Codex CLI (`codex exec --json`) streaming process
//   opencode           the OpenCode CLI (`opencode run`) streaming process
//   claude-code        the Claude Code CLI as a one-shot streaming process
//   gemini-cli         the Gemini CLI as a one-shot streaming process
//
// Every adapter conforms to the same contract as the dsh adapter (mod.mjs):
//
//   { launch, initialize, prompt, cancel, shutdown, close, on,
//     exited, pid, timeouts, report }
//
// so the executor wrapper in core/executor can drive all of them identically.
// Adapter selection is resolved in this order: `uh serve --adapter <name>` >
// UH_ADAPTER env > data/config/config.json (adapter.harness, default
// 'deepseek').

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { UhError, ERR, redact } from '../errors/mod.mjs';
import { createAdapter as createDshAdapter } from './mod.mjs';

const DEFAULT_TIMEOUTS = {
  startup: 60_000,
  initialize: 120_000,
  prompt: 0,          // 0 = no prompt timeout: a long turn is not an error
  shutdown: 15_000,
  terminate: 10_000,
};

/** Registry descriptors, in preference order. */
export const ADAPTERS = {
  deepseek: {
    id: 'deepseek',
    label: 'DeepSeek (dsh SDK)',
    kind: 'stdio-jsonrpc',
    description: 'The pinned @deepseek-ai/dsh harness over stdio JSON-RPC (the original adapter).',
    requiresRuntime: true,
  },
  omniroute: {
    id: 'omniroute',
    label: 'OmniRoute gateway',
    kind: 'http-sse',
    description: 'A local multi-account OmniRoute LLM router speaking the OpenAI chat-completions API (streaming).',
    requiresRuntime: false,
  },
  'openai-compatible': {
    id: 'openai-compatible',
    label: 'OpenAI-compatible HTTP/SSE',
    kind: 'http-sse',
    description: 'Any local OpenAI-compatible router/gateway (llama.cpp, LM Studio, Ollama /v1, vLLM, …).',
    requiresRuntime: false,
  },
  'claude-code': {
    id: 'claude-code',
    label: 'Claude Code CLI',
    kind: 'cli-process',
    description: 'The Claude Code CLI in one-shot streaming JSON mode.',
    requiresRuntime: false,
  },
  'gemini-cli': {
    id: 'gemini-cli',
    label: 'Gemini CLI',
    kind: 'cli-process',
    description: 'The Gemini CLI in one-shot mode, streamed line by line.',
    requiresRuntime: false,
  },
  codex: {
    id: 'codex',
    label: 'OpenAI Codex CLI',
    kind: 'cli-process',
    description: 'The OpenAI Codex CLI (`codex exec --json`) in one-shot streaming JSONL mode.',
    requiresRuntime: false,
  },
  opencode: {
    id: 'opencode',
    label: 'OpenCode CLI',
    kind: 'cli-process',
    description: 'The OpenCode CLI (`opencode run`) in one-shot streaming mode.',
    requiresRuntime: false,
  },
};

const ALIASES = {
  dsh: 'deepseek',
  deepseek: 'deepseek',
  omniroute: 'omniroute',
  openai: 'openai-compatible',
  'openai-compatible': 'openai-compatible',
  claude: 'claude-code',
  'claude-code': 'claude-code',
  gemini: 'gemini-cli',
  'gemini-cli': 'gemini-cli',
  codex: 'codex',
  'codex-cli': 'codex',
  opencode: 'opencode',
  'open-code': 'opencode',
};

export function listAdapters() {
  return Object.values(ADAPTERS);
}

/** Resolve a user-supplied adapter name (or alias) to a registry id. */
export function normalizeAdapterName(name) {
  if (!name || typeof name !== 'string') return null;
  const id = ALIASES[name.trim().toLowerCase()];
  return id || null;
}

export function isAdapter(name) {
  return normalizeAdapterName(name) != null;
}

/**
 * Create an adapter by registry name. Throws ADAPTER_UNKNOWN for anything
 * unregistered — never silently falls back.
 */
export function createNamedAdapter(name, opts = {}) {
  const id = normalizeAdapterName(name);
  if (!id) {
    throw new UhError(ERR.ADAPTER_UNKNOWN, `unknown harness adapter "${name}"`, { adapter: String(name) },
      `Run \`uh adapters\` to list the registered adapters.`);
  }
  const T = { ...DEFAULT_TIMEOUTS, ...(opts.timeouts || {}) };
  const base = { log: opts.log, timeouts: T };
  switch (id) {
    case 'deepseek':
      return createDshAdapter({ ...opts, timeouts: T });
    case 'omniroute':
      return createOpenAiHttpAdapter({ ...base, ...opts, timeouts: T,
        baseUrl: opts.baseUrl || opts.env?.UH_OMNIROUTE_BASE_URL || 'http://127.0.0.1:8090/v1',
        model: opts.model || opts.env?.UH_OMNIROUTE_MODEL || 'auto',
        apiKey: opts.apiKey ?? opts.env?.UH_OMNIROUTE_API_KEY ?? null,
        label: 'omniroute' });
    case 'openai-compatible':
      return createOpenAiHttpAdapter({ ...base, ...opts, timeouts: T,
        baseUrl: opts.baseUrl || opts.env?.UH_OPENAI_BASE_URL || 'http://127.0.0.1:11434/v1',
        model: opts.model || opts.env?.UH_OPENAI_MODEL || 'default',
        apiKey: opts.apiKey ?? opts.env?.UH_OPENAI_API_KEY ?? null,
        label: 'openai-compatible' });
    case 'claude-code':
      return createCliProcessAdapter({ ...base, ...opts, timeouts: T,
        command: opts.command || opts.env?.UH_CLAUDE_COMMAND || 'claude',
        args: opts.args || (opts.env?.UH_CLAUDE_ARGS ? shellWords(opts.env.UH_CLAUDE_ARGS) : ['-p', '--output-format', 'stream-json', '--verbose']),
        promptMode: opts.promptMode || 'arg',
        label: 'claude-code' });
    case 'gemini-cli':
      return createCliProcessAdapter({ ...base, ...opts, timeouts: T,
        command: opts.command || opts.env?.UH_GEMINI_COMMAND || 'gemini',
        args: opts.args || (opts.env?.UH_GEMINI_ARGS ? shellWords(opts.env.UH_GEMINI_ARGS) : ['-p']),
        promptMode: opts.promptMode || 'arg',
        label: 'gemini-cli' });
    case 'codex':
      return createCliProcessAdapter({ ...base, ...opts, timeouts: T,
        command: opts.command || opts.env?.UH_CODEX_COMMAND || 'codex',
        args: opts.args || (opts.env?.UH_CODEX_ARGS ? shellWords(opts.env.UH_CODEX_ARGS) : ['exec', '--json']),
        promptMode: opts.promptMode || 'arg',
        label: 'codex' });
    case 'opencode':
      return createCliProcessAdapter({ ...base, ...opts, timeouts: T,
        command: opts.command || opts.env?.UH_OPENCODE_COMMAND || 'opencode',
        args: opts.args || (opts.env?.UH_OPENCODE_ARGS ? shellWords(opts.env.UH_OPENCODE_ARGS) : ['run']),
        promptMode: opts.promptMode || 'arg',
        label: 'opencode' });
    default:
      throw new UhError(ERR.UH_INTERNAL, `adapter "${id}" has no factory`);
  }
}

// ---------------------------------------------------------------------------
// Shared emitter plumbing
// ---------------------------------------------------------------------------

function makeEmitter(log) {
  const listeners = new Map();
  return {
    on(name, fn) {
      if (!listeners.has(name)) listeners.set(name, new Set());
      listeners.get(name).add(fn);
      return () => listeners.get(name)?.delete(fn);
    },
    emit(name, payload) {
      for (const fn of listeners.get(name) || []) {
        try { fn(payload); } catch (e) { log?.warn?.('listener failed', { name, err: e.message }); }
      }
    },
  };
}

function noop() {}

/**
 * Audit 1.1: spawn children with the environment they are given, verbatim —
 * never merged with process.env, which carries operator-wide secrets. An
 * empty/absent env inherits the parent (Node's default) so standalone adapter
 * construction keeps working; the executor factory passes a full allowlisted
 * environment (taskEnvAllowlist) on the task path.
 */
function spawnEnv(env) {
  return env && Object.keys(env).length > 0 ? env : undefined;
}

/**
 * Audit 1.2: split an env-provided argument string into argv the way a shell
 * would — whitespace-separated, with single- and double-quoted runs kept
 * whole. `UH_CLAUDE_ARGS` / `UH_GEMINI_ARGS` used a bare split(' '), which
 * made quoted paths and multi-word values impossible to express.
 * shortcut: no backslash escapes inside quotes; upgrade if a CLI needs them.
 */
export function shellWords(value) {
  const out = [];
  let cur = '';
  let has = false;
  let quote = null;
  for (const ch of String(value || '')) {
    if (quote) {
      if (ch === quote) quote = null;
      else cur += ch;
      continue;
    }
    if (ch === '"' || ch === "'") { quote = ch; has = true; continue; }
    if (ch === ' ' || ch === '\t') {
      if (has || cur) { out.push(cur); cur = ''; has = false; }
      continue;
    }
    cur += ch;
    has = true;
  }
  if (has || cur) out.push(cur);
  return out;
}

// ---------------------------------------------------------------------------
// Resilience chain
// ---------------------------------------------------------------------------

/**
 * Build the adapter chain for a primary selection: the active adapter first,
 * then the configured fallbacks (`adapter.harnessChain`), deduplicated and
 * order-stable.
 */
export function adapterChainFromConfig(primary, config) {
  const chain = [normalizeAdapterName(primary) || 'deepseek'];
  for (const raw of config?.adapter?.harnessChain || []) {
    const id = normalizeAdapterName(raw);
    if (id && !chain.includes(id)) chain.push(id);
  }
  return chain;
}

/**
 * An adapter that tries each name in `names` in order at launch time and
 * serves the task with the first one that actually starts. `resolveOptions`
 * maps a registry id to that adapter's createNamedAdapter options (config
 * sections differ per adapter). One dead gateway therefore degrades the task
 * to the next harness instead of failing it.
 *
 * Conforms to the same contract as every other adapter, so it plugs straight
 * into createAdapterExecutor.
 */
export function createResilientAdapter({ names, resolveOptions, log = consoleShim(), timeouts = {} }) {
  const T = { ...DEFAULT_TIMEOUTS, ...timeouts };
  const { on, emit } = makeEmitter(log);
  let inner = null;
  let chosen = null;
  const startErrors = [];

  function guard(method) {
    if (!inner) {
      throw new UhError(ERR.DSH_START_FAILED, `harness adapter not launched (call launch() first)`, { method });
    }
    return inner;
  }

  return {
    kind: 'resilient',
    chain: names,
    get chosen() { return chosen; },
    on,
    get exited() { return inner ? inner.exited : null; },
    get pid() { return inner ? inner.pid : null; },
    timeouts: T,

    async launch() {
      for (const name of names) {
        const candidate = createNamedAdapter(name, { ...resolveOptions(name), log, timeouts: T });
        try {
          await candidate.launch();
          inner = candidate;
          chosen = name;
          // Forward the delegate's events to the wrapper's listeners (the
          // executor attached its listeners here, before launch).
          for (const evt of ['event', 'status', 'reasoning', 'stderr', 'exit', ...SDK_NOTIFICATIONS_FALLBACK]) {
            candidate.on(evt, (payload) => emit(evt, payload));
          }
          if (names[0] !== name) {
            emit('status', { adapter: name, fallback: true, note: `${names[0]} unavailable; serving with ${name}` });
          }
          return;
        } catch (e) {
          startErrors.push(`${name}: ${e.message?.slice(0, 200)}`);
        }
      }
      throw new UhError(ERR.DSH_START_FAILED,
        `no harness adapter in the chain could start (${startErrors.join(' | ')})`,
        { chain: names },
        'Check the endpoints/commands of the adapters in `uh adapters`, or fix the primary harness.');
    },
    initialize: () => guard('initialize').initialize(),
    prompt: (params) => guard('prompt').prompt(params),
    cancel: (opts) => inner ? inner.cancel(opts) : Promise.resolve(),
    shutdown: () => { try { inner?.shutdown(); } catch {} },
    close: () => { try { inner?.close(); } catch {} },
    report: () => ({
      ...(inner ? inner.report() : {}),
      // Chain metadata last so `adapter` names the chosen harness and the
      // resilience context is always present.
      adapter: chosen || 'chain',
      chain: names,
      chosen,
      startErrors,
    }),
  };
}

const SDK_NOTIFICATIONS_FALLBACK = ['subagent.started', 'subagent.finished'];

// ---------------------------------------------------------------------------
// HTTP + SSE adapter (omniroute / openai-compatible)
// ---------------------------------------------------------------------------

/**
 * Streams one chat-completions request per prompt over SSE. The adapter
 * process model differs from dsh — there is no persistent child — so launch()
 * and initialize() verify reachability instead, and the prompt's completion
 * settles the task (exit code 0) exactly like a child exit.
 */
export function createOpenAiHttpAdapter({ baseUrl, model, apiKey, allowInsecureRemote = false, historyMessages = 40, label = 'openai-compatible', log = consoleShim(), timeouts = {} }) {
  log = log || consoleShim();
  const T = { ...DEFAULT_TIMEOUTS, ...timeouts };
  const { on, emit } = makeEmitter(log);
  let controller = null;        // AbortController for the in-flight prompt
  let exited = null;            // {code, signal} once the current prompt settled
  let lastError = null;
  const base = String(baseUrl || '').replace(/\/+$/, '');

  // Audit 3.1: per-session conversation history. The HTTP/SSE endpoint is
  // stateless, so without this every prompt was a context-free single turn.
  // Capped (oldest dropped) so a long session cannot grow the request without
  // bound; a failed turn is never recorded. sessionId is what the executor
  // passes — a linked continuation keeps its history, a new session starts
  // fresh.
  const histories = new Map();  // sessionId -> [{role, content}, ...]
  // Upper bound on tracked sessions; oldest is evicted when exceeded.
  const HISTORY_MAX_SESSIONS = 128;

  // Audit 1.4: an API key must never be sent to a plain-HTTP non-loopback
  // endpoint. Loopback and https are fine; anything else needs the explicit
  // adapter option `allowInsecureRemote: true` (operator opt-in, e.g. a LAN
  // llama.cpp box), checked here — before any request is ever made.
  {
    let u = null;
    try { u = new URL(base); } catch { /* invalid URL: fetch will fail; not this check's job */ }
    if (u && u.protocol === 'http:') {
      const host = u.hostname.toLowerCase();
      const loopback = host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]'
        || /^127\.\d+\.\d+\.\d+$/.test(host) || host.endsWith('.localhost');
      if (!loopback && !allowInsecureRemote) {
        throw new UhError(ERR.DSH_START_FAILED,
          `${label}: refusing plain-HTTP non-loopback baseUrl "${base}" — set allowInsecureRemote: true on the adapter to send credentials there`,
          { baseUrl: base },
          'Use https, or a loopback address, or explicitly allow the insecure endpoint in the adapter config.');
      }
    }
  }

  function headers() {
    const h = { 'content-type': 'application/json', accept: 'text/event-stream' };
    if (apiKey) h.authorization = `Bearer ${apiKey}`;
    return h;
  }

  async function checkReachable() {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), Math.max(T.startup, 1000));
    try {
      // redirect: 'error' — a redirect must never carry the Bearer key to
      // another origin.
      const res = await fetch(`${base}/models`, { headers: headers(), signal: ctl.signal, redirect: 'error' });
      if (!res.ok) throw new UhError(ERR.DSH_START_FAILED, `${label} endpoint answered ${res.status} for ${base}/models`, { baseUrl: base },
        'Start the local router/gateway, or point UH_ADAPTER config at a reachable one.');
    } catch (e) {
      if (e instanceof UhError) throw e;
      throw new UhError(ERR.DSH_START_FAILED, `${label} endpoint unreachable at ${base}: ${e.message}`, { baseUrl: base },
        'Start the local router/gateway, or correct the adapter base URL.');
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    kind: 'http-sse',
    label,
    baseUrl: base,
    model,
    launch: checkReachable,
    initialize: noop,
    on,
    get exited() { return exited; },
    get pid() { return null; },
    timeouts: T,

    async prompt({ sessionId = null, text }) {
      exited = null;
      controller = new AbortController();
      let output = '';
      const sessionKey = String(sessionId || 'default');
      const history = histories.get(sessionKey) || [];
      const messages = [...history, { role: 'user', content: String(text || '') }];
      const timer = T.prompt > 0 ? setTimeout(() => controller.abort(new UhError(ERR.DSH_TIMEOUT, `${label} prompt exceeded ${T.prompt}ms`)), T.prompt) : null;
      try {
        const res = await fetch(`${base}/chat/completions`, {
          method: 'POST',
          headers: headers(),
          signal: controller.signal,
          redirect: 'error',
          body: JSON.stringify({ model, stream: true, messages }),
        });
        if (!res.ok || !res.body) {
          const detail = await res.text().catch(() => '');
          throw new UhError(ERR.DSH_PROTOCOL_ERROR, `${label} chat/completions failed: HTTP ${res.status} ${redact(detail).slice(0, 300)}`, { status: res.status });
        }
        // SSE: lines of `data: {...}` terminated by `data: [DONE]`. Anything
        // that is not parseable JSON is surfaced as raw output, never dropped.
        const decoder = new TextDecoder();
        let buf = '';
        let done = false;
        const handleLine = (line) => {
          if (!line || !line.startsWith('data:')) return false;
          const data = line.slice(5).trim();
          if (data === '[DONE]') return true;
          try {
            const evt = JSON.parse(data);
            const delta = evt?.choices?.[0]?.delta?.content;
            if (typeof delta === 'string' && delta.length) {
              output += delta;
              emit('event', { delta });
            }
            const reasoning = evt?.choices?.[0]?.delta?.reasoning_content ?? evt?.choices?.[0]?.delta?.reasoning;
            if (typeof reasoning === 'string' && reasoning.length) emit('reasoning', { reasoning });
          } catch {
            emit('event', { raw: data.slice(0, 2000) });
          }
          return false;
        };
        for await (const chunk of res.body) {
          buf += decoder.decode(chunk, { stream: true });
          let idx;
          while ((idx = buf.indexOf('\n')) >= 0) {
            const line = buf.slice(0, idx).trim();
            buf = buf.slice(idx + 1);
            if (handleLine(line)) { done = true; break; }
          }
          if (done) break;
        }
        // Audit 1.4: a server that ends the stream without a final newline
        // would otherwise silently drop its trailing buffered line.
        if (!done && buf.trim()) handleLine(buf.trim());
      } catch (e) {
        lastError = e;
        emit('stderr', `${label}: ${e.message}`);
        exited = { code: null, signal: null, error: e };
        emit('exit', exited);
        throw e instanceof UhError ? e : new UhError(ERR.DSH_ABNORMAL_EXIT, `${label} prompt failed: ${e.message}`, {}, undefined, e);
      } finally {
        if (timer) clearTimeout(timer);
        controller = null;
      }
      exited = { code: 0, signal: null };
      // Audit 3.1: record the completed turn (user + assistant) in the
      // session's history, bounded to historyMessages messages per session.
      // The map itself is bounded too: a long-lived node serving endless new
      // sessionIds would otherwise grow it forever; evict the oldest session
      // (Map insertion order) when full.
      if (output.trim()) {
        const next = [...messages, { role: 'assistant', content: output }];
        if (!histories.has(sessionKey) && histories.size >= HISTORY_MAX_SESSIONS) {
          histories.delete(histories.keys().next().value);
        }
        histories.set(sessionKey, next.slice(Math.max(0, next.length - historyMessages)));
      }
      emit('exit', exited);
      return { output };
    },

    cancel: async () => { try { controller?.abort(); } catch {} },
    shutdown: noop,
    close: noop,
    report: () => ({
      adapter: label,
      baseUrl: base,
      model,
      inFlight: controller != null,
      exited,
      lastError: lastError ? String(lastError.message).slice(0, 500) : null,
    }),
  };
}

// ---------------------------------------------------------------------------
// CLI process adapter (claude-code / gemini-cli)
// ---------------------------------------------------------------------------

/**
 * One child process per prompt: launch()/initialize() verify the CLI is on
 * PATH (`--version`), prompt() spawns the CLI with the prompt, streams stdout
 * lines as task.output, and settles the task on child exit.
 */
export function createCliProcessAdapter({ command, args, promptMode = 'arg', label = 'cli', log = consoleShim(), timeouts = {}, cwd, env = {} }) {
  log = log || consoleShim();
  const T = { ...DEFAULT_TIMEOUTS, ...timeouts };
  const { on, emit } = makeEmitter(log);
  let child = null;
  let exited = null;
  let stderrTail = [];
  let verified = false;

  // Windows: npm installs CLI adapters as .cmd shims, which CreateProcess cannot
  // launch and Node refuses to exec directly (EINVAL, CVE-2024-27980). Real
  // executables are spawned directly; .cmd/.bat shims go through cmd.exe with
  // verbatim CRT-quoted arguments (`call` keeps cmd's quote-strip rule from
  // mangling a quoted shim path — round-trip probed on real Windows).
  function quoteForCmd(arg) {
    const s = String(arg);
    if (s === '') return '""';
    if (!/[ \t"]/.test(s)) return s;
    let out = '"';
    for (let i = 0; i < s.length;) {
      const c = s[i];
      if (c === '\\') {
        let n = 0;
        while (s[i + n] === '\\') n++;
        const beforeQuote = s[i + n] === '"';
        const doubles = (beforeQuote || i + n === s.length) ? n * 2 : n;
        out += '\\'.repeat(doubles);
        if (beforeQuote) { out += '\\"'; i += n + 1; } else { i += n; }
      } else if (c === '"') {
        out += '\\"';
        i++;
      } else {
        out += c;
        i++;
      }
    }
    return out + '"';
  }
  function resolveWinCommand(cmd) {
    const s = String(cmd);
    if (/\.(exe|com)$/i.test(s)) return { target: s, viaCmd: false };
    if (/\.(cmd|bat)$/i.test(s)) return { target: path.resolve(s), viaCmd: true };
    const exts = (process.env.PATHEXT || '.COM;.EXE;.BAT;.CMD').split(';');
    const dirs = /[\\/]/.test(s) ? [path.dirname(s)] : (process.env.PATH || '').split(';').filter(Boolean);
    for (const dir of dirs) {
      for (const ext of exts) {
        const candidate = path.join(dir.trim(), path.basename(s) + ext.toLowerCase());
        if (fs.existsSync(candidate)) {
          return { target: candidate, viaCmd: /\.(cmd|bat)$/i.test(candidate) };
        }
      }
    }
    return { target: null, viaCmd: false }; // unresolvable: spawn reports its own ENOENT
  }
  function spawnAdapter(cmd, args, opts) {
    if (process.platform !== 'win32') return spawn(cmd, args, opts);
    const { target, viaCmd } = resolveWinCommand(cmd);
    if (!viaCmd) return spawn(cmd, args, opts);
    const line = `call "${target}" ${args.map(quoteForCmd).join(' ')}`;
    return spawn('cmd.exe', ['/d', '/s', '/c', line], { ...opts, windowsVerbatimArguments: true });
  }

  function emitExit(info) {
    exited = info;
    emit('exit', info);
  }

  return {
    kind: 'cli-process',
    label,
    command,
    args,
    launch: async () => {
      if (verified) return;
      await new Promise((resolve, reject) => {
        const probe = spawnAdapter(command, ['--version'], { cwd: cwd || undefined, env: spawnEnv(env), shell: false, stdio: ['ignore', 'pipe', 'pipe'] });
        let out = '';
        probe.stdout?.on('data', (d) => { out += d; });
        const timer = setTimeout(() => { try { probe.kill(); } catch {} reject(new UhError(ERR.DSH_START_FAILED, `${command} --version did not answer within ${T.startup}ms`, { command })); }, T.startup);
        probe.on('error', (e) => { clearTimeout(timer); reject(new UhError(ERR.DSH_START_FAILED, `${label}: cannot run "${command}": ${e.message}`, { command },
          `Install the ${label} CLI or point the adapter command at its full path.`)); });
        probe.on('exit', (code) => {
          clearTimeout(timer);
          if (code === 0) { log.info?.(`${label} CLI found`, { version: out.trim().slice(0, 120) }); resolve(); }
          else reject(new UhError(ERR.DSH_START_FAILED, `${label}: "${command} --version" exited ${code}`, { command }));
        });
      });
      verified = true;
    },
    initialize: noop,
    on,
    get exited() { return exited; },
    get pid() { return child?.pid ?? null; },
    timeouts: T,

    prompt({ text }) {
      exited = null;
      stderrTail = [];
      const promptText = String(text || '');
      // Audit 1.2: in arg mode the prompt is the last argv element with no
      // end-of-options separator, and the real CLIs' `--` handling is
      // UNVERIFIED — so a prompt starting with `-` would be parsed as a flag.
      // Reject it instead of injecting. Configurations whose CLI takes the
      // prompt on stdin set promptMode: 'stdin' (audit 1.2) and are unaffected.
      if (promptMode === 'arg' && /^-/.test(promptText)) {
        throw new UhError(ERR.DSH_PROTOCOL_ERROR,
          `${label}: prompt rejected — it begins with "-" and would arrive as a CLI flag (set adapter promptMode "stdin" for CLIs that read the prompt from stdin)`,
          { label, promptHead: promptText.slice(0, 60) });
      }
      const fullArgs = promptMode === 'arg' ? [...args, promptText] : args;
      const viaStdin = promptMode === 'stdin';
      child = spawnAdapter(command, fullArgs, {
        cwd: cwd || undefined,
        env: spawnEnv(env),
        shell: false,
        stdio: ['pipe', 'pipe', 'pipe'],
        // Own process group on POSIX so cancel() can take down grandchildren
        // (shells, ripgrep, …) the CLI spawns. Windows uses taskkill /T.
        detached: process.platform !== 'win32',
      });
      // T.prompt === 0 means "a long turn is not an error" — no timer at all
      // (a 24-hour setTimeout would be indistinguishable from a leak).
      let promptTimer = null;
      if (T.prompt > 0) {
        promptTimer = setTimeout(() => {
          emit('stderr', `${label}: prompt exceeded ${T.prompt}ms — terminating`);
          try { child.kill('SIGKILL'); } catch {}
        }, T.prompt);
      }
      const stdout = child.stdout;
      let buf = '';
      stdout.setEncoding('utf8');
      stdout.on('data', (d) => {
        buf += d;
        let idx;
        while ((idx = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, idx).trim();
          buf = buf.slice(idx + 1);
          if (!line) continue;
          // Claude stream-json lines carry typed events; surface the text
          // deltas as output and everything else raw so nothing is lost.
          let parsed = null;
          try { parsed = JSON.parse(line); } catch { /* plain text line */ }
          if (parsed) {
            const texts = collectStrings(parsed);
            if (texts.length) emit('event', { delta: texts.join('') });
            else emit('event', { raw: line.slice(0, 2000) });
          } else {
            emit('event', { delta: line + '\n' });
          }
        }
      });
      child.stderr?.setEncoding('utf8');
      child.stderr?.on('data', (d) => {
        stderrTail.push(String(d));
        if (stderrTail.length > 50) stderrTail.shift();
        emit('stderr', String(d));
      });
      if (viaStdin) {
        // Audit 1.2: prompt mode for CLIs that read the prompt from stdin —
        // the text is never an argv element, so it cannot be parsed as flags.
        child.stdin?.end(promptText);
      }
      child.on('error', (e) => {
        if (promptTimer) { clearTimeout(promptTimer); promptTimer = null; }
        emitExit({ code: null, signal: null, error: e });
      });
      child.on('exit', (code, signal) => {
        if (promptTimer) { clearTimeout(promptTimer); promptTimer = null; }
        emitExit({ code, signal });
      });
      return { pid: child.pid };
    },

    cancel: async ({ timeoutMs = T.terminate } = {}) => {
      if (!child || child.exitCode != null) return;
      const c = child;
      try { c.kill('SIGTERM'); } catch {}
      const timer = setTimeout(() => { try { c.kill('SIGKILL'); } catch {} }, Math.max(timeoutMs, 0));
      c.once('exit', () => clearTimeout(timer));
      if (process.platform === 'win32' && c.pid) {
        try { spawn('taskkill', ['/PID', String(c.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' }); } catch {}
      } else if (c.pid) {
        // Take down the whole process group (the child was spawned detached).
        try { process.kill(-c.pid, 'SIGTERM'); } catch {}
        const groupTimer = setTimeout(() => { try { process.kill(-c.pid, 'SIGKILL'); } catch {} }, Math.max(timeoutMs, 0));
        c.once('exit', () => clearTimeout(groupTimer));
      }
    },
    shutdown: noop,
    close: noop,
    report: () => ({
      adapter: label,
      command,
      pid: child?.pid ?? null,
      exited,
      lastStderr: stderrTail.join('').slice(-2000),
    }),
  };
}

/** Recursively collect non-empty string fields from a parsed CLI JSON event. */
function collectStrings(value, out = [], depth = 0) {
  if (depth > 4 || value == null) return out;
  if (typeof value === 'string') { if (value.trim()) out.push(value); return out; }
  if (Array.isArray(value)) { for (const v of value) collectStrings(v, out, depth + 1); return out; }
  if (typeof value === 'object') {
    for (const key of ['text', 'content', 'delta', 'message', 'chunk', 'item']) {
      if (value[key] != null) collectStrings(value[key], out, depth + 1);
    }
  }
  return out;
}

function consoleShim() {
  return {
    info: (...a) => console.log(...a),
    warn: (...a) => console.warn(...a),
    error: (...a) => console.error(...a),
    debug: () => {},
    child: () => consoleShim(),
  };
}
