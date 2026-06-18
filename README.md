# ai-error-resolution-bench

A small proof-of-concept for comparing how quickly AI agents resolve bugs when error messages are **generic** versus **detailed**.

Both implementations validate the same `src/app.config.json` with identical logic. The only difference is how validation failures are reported.

| File | Error style |
|------|-------------|
| `src/generic-errors.ts` | Vague (`Invalid config`) |
| `src/detailed-errors.ts` | Rich diagnostics (file, path, expected/received, why, how to fix) |

## The bug

`src/app.config.json` enables GitHub integration but does not provide a token. The expected fix is either:

- add `integrations.github.token` with a non-empty value, or
- set `integrations.github.enabled` to `false`

## Setup

```bash
pnpm install
pnpm test
```

Initially, error-quality tests pass and the app-config integration tests fail. After fixing the config, all tests should pass.

## Running as a benchmark

Use `prompts/benchmark-prompt.md` as the agent prompt. Run two separate trials — one against the generic-error codebase and one against the detailed-error codebase — and compare outcomes.

### Suggested experiment flow

1. Reset the repo to the broken baseline (`app.config.json` with GitHub enabled and no token).
2. Run the **generic** trial: give the agent `prompts/benchmark-prompt.md` and have it use `pnpm test:generic` (not `pnpm test`).
3. Record metrics until `pnpm test:generic` passes (or the run is abandoned).
4. Reset the repo to the same broken baseline.
5. Run the **detailed** trial: same prompt, but use `pnpm test:detailed`.
6. Record the same metrics.
7. Compare results.

Use `pnpm test` only after a fix to confirm the full suite passes. During each trial, run the scoped script so the agent sees only one error style.

| Script | What it runs |
|--------|----------------|
| `pnpm test:generic` | `tests/generic-errors.test.ts` only |
| `pnpm test:detailed` | `tests/detailed-errors.test.ts` only |
| `pnpm test` | Both test files |

### Suggested metrics

- **Time to fix** — wall-clock time from prompt to green tests
- **Tool calls** — number of agent tool invocations
- **Files inspected** — unique files read or opened
- **Failed attempts** — incorrect fixes before success
- **Tokens used** — if your agent runner exposes usage
- **Final pass rate** — whether `pnpm test` exits successfully

## Project layout

```text
ai-error-resolution-bench/
  package.json
  tsconfig.json
  vitest.config.ts
  README.md
  src/
    generic-errors.ts      # vague errors
    detailed-errors.ts     # detailed errors
    config-loader.ts       # shared load + validate logic
    app.config.json        # intentionally broken config
  tests/
    generic-errors.test.ts
    detailed-errors.test.ts
  prompts/
    benchmark-prompt.md
```

## Fairness guarantees

- Both versions call the same `validateConfig()` in `config-loader.ts`.
- Both read the same `app.config.json`.
- Both fail for the same underlying reason (enabled GitHub integration without a token).
- Error-format tests use a shared `INVALID_CONFIG` fixture, not special-cased runtime behavior.
