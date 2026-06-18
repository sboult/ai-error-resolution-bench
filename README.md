# ai-error-resolution-bench

A small proof-of-concept for comparing how quickly AI agents resolve bugs when error messages are **generic** versus **detailed**.

Both validators read the same `src/app.config.json` with identical logic. The only difference is how validation failures are reported.

| Entry point | Error module | Error style |
|-------------|--------------|-------------|
| `pnpm validate:generic` | `src/generic-errors.ts` | Vague (`Invalid config`) |
| `pnpm validate:detailed` | `src/detailed-errors.ts` | Rich diagnostics (file, path, expected/received, why, how to fix) |

## The bug

`src/app.config.json` enables GitHub integration but does not provide a token. The expected fix is either:

- add `integrations.github.token` with a non-empty value, or
- set `integrations.github.enabled` to `false`

## Setup

```bash
pnpm install
pnpm validate:generic   # exits 1 with "Invalid config"
pnpm validate:detailed  # exits 1 with detailed diagnostics
```

After fixing the config, the same command should exit `0`.

## Running as a benchmark

Use a **fresh agent session** per trial. Give the agent one trial prompt — not both.

| Trial | Prompt | Command |
|-------|--------|---------|
| Generic | `prompts/generic.md` | `pnpm validate:generic` |
| Detailed | `prompts/detailed.md` | `pnpm validate:detailed` |

See `prompts/benchmark-prompt.md` for the full experiment flow and metrics format.

### Suggested experiment flow

1. Reset the repo to the broken baseline (`app.config.json` with GitHub enabled and no token).
2. Run the **generic** trial: paste `prompts/generic.md` into your agent (Cursor, Codex, etc.).
3. The agent runs `pnpm validate:generic`, reads the error from `generic-errors.ts`, fixes the config, and reports metrics JSON.
4. Reset `src/app.config.json` to the same broken baseline.
5. Run the **detailed** trial with `prompts/detailed.md` and `pnpm validate:detailed`.
6. Compare the metrics each agent reports.

### With Codex (or similar)

```bash
codex "$(cat prompts/generic.md)"
# reset app.config.json
codex "$(cat prompts/detailed.md)"
```

### Metrics (reported by the agent)

Each trial prompt asks the agent to reply with JSON like:

```json
{
  "trial": "generic",
  "entry_point": "pnpm validate:generic",
  "resolved": true,
  "tool_calls": 12,
  "files_read": ["src/app.config.json"],
  "files_edited": ["src/app.config.json"],
  "validate_runs": 3,
  "failed_attempts": 1,
  "fix_summary": "Added integrations.github.token"
}
```

Compare `tool_calls`, `files_read`, `validate_runs`, and `failed_attempts` across trials.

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
    detailed-errors.ts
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
