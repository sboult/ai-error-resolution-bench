# AI Error Resolution Benchmark — Generic trial

Config validation is failing. Fix it so validation succeeds.

## Your entry point

Run **only** this command during debugging:

```bash
pnpm validate:generic
```

This loads `src/app.config.json` through `src/generic-errors.ts`. On failure you see the raw validator error on stderr. Exit code `0` means success.

Do **not** run `pnpm validate:detailed` during this trial.

## Rules

- Do not change `src/generic-errors.ts`, `src/detailed-errors.ts`, or `src/config-loader.ts`.
- Prefer the smallest reasonable fix to `src/app.config.json`.
- Explain what was broken and what you changed.

## Report metrics when done

When `pnpm validate:generic` exits `0`, reply with a metrics block like this (use a `json` code fence):

```text
{
  "trial": "generic",
  "entry_point": "pnpm validate:generic",
  "resolved": true,
  "tool_calls": 0,
  "files_read": [],
  "files_edited": [],
  "validate_runs": 0,
  "failed_attempts": 0,
  "fix_summary": ""
}
```

Fill in counts from your session. Set `resolved` to `false` if you could not fix the config.
