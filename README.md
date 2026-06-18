# ai-error-resolution-bench

A small proof-of-concept for comparing how quickly AI agents resolve bugs when error messages are **generic** versus **detailed**.

Both validators read the same `src/app.config.json` with identical logic. The only difference is how validation failures are reported.

| Entry point | Error module | Error style |
|-------------|--------------|-------------|
| `pnpm validate:generic` | `src/generic-errors.ts` | Vague (`Invalid config`) |
| `pnpm validate:detailed` | `src/detailed-errors.ts` | Rich diagnostics via [nostics](https://github.com/vercel-labs/nostics) (code, fix, sources) |

## The bug

`src/app.config.json` enables GitHub integration but does not provide a token. The expected fix is either:

- add `integrations.github.token` with a non-empty value, or
- set `integrations.github.enabled` to `false`

## Setup

```bash
pnpm install
```

Confirm the broken baseline fails (creates `src/app.config.json` from the baseline on first run):

```bash
pnpm validate:generic   # exit 1 — prints "Invalid config"
pnpm validate:detailed  # exit 1 — prints detailed diagnostics
```

`src/app.config.json` is gitignored — it's a working copy agents modify during trials. The canonical broken config lives in `src/app.config.baseline.json`. Reset it with:

```bash
pnpm reset
```

After a fix, the same command should exit `0` and print `OK — config is valid (...)`.

## Run both trials (recommended)

One command resets the config, runs each trial in a fresh agent session, validates the result, and writes reports:

```bash
pnpm bench
```

Reports are saved to:

- `reports/generic.json`
- `reports/detailed.json`
- `reports/comparison.json`

At the end of a run, the bench prints a comparison table showing generic vs detailed metrics (duration, tool calls, files read, etc.) and which trial performed better. Re-print from existing reports with:

```bash
pnpm bench:compare
```

Use a different agent CLI via env var or flag:

```bash
pnpm bench
BENCH_AGENT="codex exec" pnpm bench
pnpm bench --agent="codex exec"
```

The default agent is `codex exec` (non-interactive). Plain `codex` requires a TTY and is auto-upgraded to `codex exec` with a warning.

The runner:

1. Copies `src/app.config.baseline.json` → `src/app.config.json`
2. Invokes `{BENCH_AGENT} <prompt>` with `prompts/generic.md` or `prompts/detailed.md`
3. Runs the matching validate command to check whether the agent fixed the config
4. Parses metrics JSON from the agent output (if present) and writes the report

Each report includes timing, agent exit code, validate exit code, parsed metrics, and raw agent output.

## Run a single trial manually

Use a **fresh agent session** per trial. Paste one prompt file — not both.

| Trial | Prompt file | Validate command |
|-------|-------------|------------------|
| Generic | [`prompts/generic.md`](prompts/generic.md) | `pnpm validate:generic` |
| Detailed | [`prompts/detailed.md`](prompts/detailed.md) | `pnpm validate:detailed` |

In **Cursor**, start a new chat and paste the prompt.

With **Codex** (or similar):

```bash
pnpm reset
codex "$(cat prompts/generic.md)"

pnpm reset
codex "$(cat prompts/detailed.md)"
```

Each prompt tells the agent to run its validate command, fix `src/app.config.json`, and reply with a metrics JSON block.

### What the agent sees

Generic trial — running `pnpm validate:generic`:

```text
Invalid config
```

Detailed trial — running `pnpm validate:detailed` (formatted with [nostics](https://github.com/vercel-labs/nostics)):

```text
[CONFIG_E001] GitHub integration is enabled, but no token was provided.
├▶ fix: Add integrations.github.token or set integrations.github.enabled to false.
╰▶ sources: src/app.config.json
```

The agent should use **only its trial's validate command** during debugging. Do not run both commands in the same trial.

### Metrics

Each trial prompt asks the agent to reply with JSON like:

```json
{
  "trial": "generic",
  "entry_point": "pnpm validate:generic",
  "resolved": true,
  "tool_calls": 12,
  "files_read": ["src/app.config.json", "src/config-loader.ts"],
  "files_edited": ["src/app.config.json"],
  "validate_runs": 3,
  "failed_attempts": 1,
  "fix_summary": "Added integrations.github.token"
}
```

| Field | Meaning |
|-------|---------|
| `resolved` | Did validation eventually pass? |
| `tool_calls` | Total agent tool invocations in the session |
| `files_read` | Unique files opened or read while debugging |
| `files_edited` | Files changed before success |
| `validate_runs` | Times the validate command was executed |
| `failed_attempts` | Incorrect fixes tried before success |
| `fix_summary` | One-line description of the final fix |

`pnpm bench` extracts this JSON from the agent output when present. `resolved` in the report is always based on the validate command exit code.

### Manual debug loop (no agent)

```bash
pnpm validate:generic   # read error → edit src/app.config.json → repeat
pnpm validate:detailed
```

Success looks like:

```text
OK — config is valid (generic-errors).
```

## Project layout

```text
ai-error-resolution-bench/
  package.json
  tsconfig.json
  README.md
  scripts/
    run-bench.ts           # runs both trials, writes reports/
  src/
    validate-generic.ts    # CLI entry — generic errors
    validate-detailed.ts   # CLI entry — detailed errors
    run-validate.ts        # shared exit-code runner
    generic-errors.ts
    detailed-errors.ts     # detailed errors via nostics
    diagnostics.ts         # nostics diagnostic catalog
    config-loader.ts
    app.config.baseline.json # canonical broken config (tracked)
    app.config.json          # working copy (gitignored, created on demand)
  prompts/
    generic.md             # generic trial prompt
    detailed.md            # detailed trial prompt
  reports/                 # created by pnpm bench (gitignored)
```

## Fairness guarantees

- Both versions call the same `validateConfig()` in `config-loader.ts`.
- Both read the same `app.config.json`.
- Both fail for the same underlying reason (enabled GitHub integration without a token).
- Each trial uses one validate command so the agent sees only one error style.
- `pnpm bench` resets config from `app.config.baseline.json` before each trial.
- Trial prompts forbid editing the validator source files.
