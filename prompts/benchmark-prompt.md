# AI Error Resolution Benchmark Prompt

The project is failing.

Your task:
Fix the project so all tests pass.

Rules:
- Do not delete tests.
- Do not weaken assertions.
- Do not change the benchmark structure.
- Prefer the smallest reasonable fix.
- Explain what was broken and what you changed.

Run (use the script for your trial — generic or detailed):

```bash
pnpm install
pnpm test:generic   # generic-error trial
# or
pnpm test:detailed  # detailed-error trial
```

Then fix the issue and run the same test script again until it passes.
