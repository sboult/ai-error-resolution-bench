# AI Error Resolution Benchmark

Compare how quickly agents fix the same config bug when errors are **generic** vs **detailed**.

Pick one trial prompt and use a **fresh agent session** for each trial:

| Trial | Prompt | Validate command |
|-------|--------|------------------|
| Generic | [prompts/generic.md](./generic.md) | `pnpm validate:generic` |
| Detailed | [prompts/detailed.md](./detailed.md) | `pnpm validate:detailed` |

Reset `src/app.config.json` to the broken baseline between trials, then compare the metrics JSON each agent reports.

## Running with Codex (or similar CLI)

```bash
codex "$(cat prompts/generic.md)"
# reset app.config.json
codex "$(cat prompts/detailed.md)"
```

## Metrics to compare

- `tool_calls` — agent tool invocations
- `files_read` — unique files opened or read
- `files_edited` — files changed before success
- `validate_runs` — how many times the validate command was run
- `failed_attempts` — wrong fixes before success
- `resolved` — whether validation eventually passed
