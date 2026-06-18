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

Confirm the broken baseline fails:

```bash
pnpm validate:generic   # exit 1 — prints "Invalid config"
pnpm validate:detailed  # exit 1 — prints detailed diagnostics
```

After a fix, the same command should exit `0` and print `OK — config is valid (...)`.

## How to run a benchmark

Run **two separate trials** (generic and detailed) with a **fresh agent session** for each. Give the agent one trial prompt — not both.

| Trial | Prompt file | Validate command |
|-------|-------------|------------------|
| Generic | [`prompts/generic.md`](prompts/generic.md) | `pnpm validate:generic` |
| Detailed | [`prompts/detailed.md`](prompts/detailed.md) | `pnpm validate:detailed` |

Each prompt tells the agent to:

1. Run its validate command and read the raw error on stderr
2. Fix `src/app.config.json` (without changing the validator source)
3. Re-run the same validate command until it exits `0`
4. Reply with a metrics JSON block

### Step-by-step

**1. Start from the broken baseline**

```bash
git checkout src/app.config.json
```

Or ensure the file looks like this:

```json
{
  "integrations": {
    "github": {
      "enabled": true
    }
  }
}
```

**2. Run the generic trial**

In **Cursor** (or another IDE agent), start a new chat and paste the contents of `prompts/generic.md`.

Or with **Codex** (or a similar CLI agent):

```bash
codex "$(cat prompts/generic.md)"
```

Let the agent work until `pnpm validate:generic` passes. Save the metrics JSON it reports at the end.

**3. Reset before the next trial**

```bash
git checkout src/app.config.json
```

**4. Run the detailed trial**

New agent session. Paste `prompts/detailed.md`, or:

```bash
codex "$(cat prompts/detailed.md)"
```

Let the agent work until `pnpm validate:detailed` passes. Save its metrics JSON.

**5. Compare results**

Compare the two metrics blocks — lower `tool_calls`, `files_read`, `validate_runs`, and `failed_attempts` on the detailed trial would support the hypothesis that richer errors help.

See [`prompts/benchmark-prompt.md`](prompts/benchmark-prompt.md) for a short experiment overview.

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

### Metrics (reported by the agent)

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

### Manual debug loop (no agent)

You can also exercise an entry point directly:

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
  src/
    validate-generic.ts    # CLI entry — generic errors
    validate-detailed.ts   # CLI entry — detailed errors
    run-validate.ts        # shared exit-code runner
    generic-errors.ts
    detailed-errors.ts     # detailed errors via nostics
    diagnostics.ts         # nostics diagnostic catalog
    config-loader.ts
    app.config.json        # intentionally broken config
  prompts/
    benchmark-prompt.md    # experiment overview
    generic.md             # generic trial prompt
    detailed.md            # detailed trial prompt
```

## Fairness guarantees

- Both versions call the same `validateConfig()` in `config-loader.ts`.
- Both read the same `app.config.json`.
- Both fail for the same underlying reason (enabled GitHub integration without a token).
- Each trial uses one validate command so the agent sees only one error style.
- Trial prompts forbid editing the validator source files.
