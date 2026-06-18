import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { resetAppConfig } from "../src/app-config.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const reportsDir = join(root, "reports");

type Trial = "generic" | "detailed";

interface TrialMetrics {
  trial: Trial;
  entry_point: string;
  resolved: boolean;
  tool_calls?: number;
  files_read?: string[];
  files_edited?: string[];
  validate_runs?: number;
  failed_attempts?: number;
  fix_summary?: string;
}

interface TrialReport {
  trial: Trial;
  started_at: string;
  duration_ms: number;
  agent_command: string;
  agent_exit_code: number | null;
  validate_command: string;
  validate_exit_code: number;
  resolved: boolean;
  metrics: TrialMetrics | null;
  agent_output: string;
  agent_error: string;
  agent_last_message: string;
}

const trials: Array<{
  name: Trial;
  promptPath: string;
  validateScript: string;
}> = [
  {
    name: "generic",
    promptPath: join(root, "prompts/generic.md"),
    validateScript: "validate:generic",
  },
  {
    name: "detailed",
    promptPath: join(root, "prompts/detailed.md"),
    validateScript: "validate:detailed",
  },
];

function parseArgs(): { agent: string } {
  const agentFlag = process.argv.find((arg) => arg.startsWith("--agent="));
  const agent =
    agentFlag?.slice("--agent=".length) ??
    process.env.BENCH_AGENT ??
    "codex exec";
  return { agent };
}

function normalizeAgentCommand(agentCommand: string): string {
  const parts = agentCommand.trim().split(/\s+/);
  if (parts[0] !== "codex") {
    return agentCommand.trim();
  }

  const hasExec = parts.includes("exec") || parts.includes("e");
  if (hasExec) {
    return agentCommand.trim();
  }

  console.warn(
    "Plain `codex` requires an interactive terminal. Using `codex exec` instead.",
  );
  return `codex exec ${parts.slice(1).join(" ")}`.trim();
}

function buildAgentArgs(
  agentCommand: string,
  prompt: string,
  trial: Trial,
): {
  executable: string;
  args: string[];
  lastMessagePath?: string;
} {
  const normalized = normalizeAgentCommand(agentCommand);
  const parts = normalized.split(/\s+/);
  const executable = parts[0];
  const args = parts.slice(1);

  if (executable !== "codex") {
    return { executable, args: [...args, prompt] };
  }

  const lastMessagePath = join(
    tmpdir(),
    `ai-error-bench-${trial}-${process.pid}.txt`,
  );

  return {
    executable,
    args: [
      ...args,
      "-C",
      root,
      "-s",
      "workspace-write",
      "-o",
      lastMessagePath,
      prompt,
    ],
    lastMessagePath,
  };
}

function resetConfig(): void {
  resetAppConfig();
}

function runValidate(script: string): number {
  const result = spawnSync("pnpm", [script], {
    cwd: root,
    encoding: "utf-8",
    env: process.env,
  });

  return result.status ?? 1;
}

function runAgent(
  agentCommand: string,
  prompt: string,
  trial: Trial,
): {
  exitCode: number | null;
  stdout: string;
  stderr: string;
  lastMessage: string;
} {
  const { executable, args, lastMessagePath } = buildAgentArgs(
    agentCommand,
    prompt,
    trial,
  );

  const result = spawnSync(executable, args, {
    cwd: root,
    encoding: "utf-8",
    env: process.env,
    maxBuffer: 50 * 1024 * 1024,
  });

  let lastMessage = "";
  if (lastMessagePath && existsSync(lastMessagePath)) {
    lastMessage = readFileSync(lastMessagePath, "utf-8").trim();
    rmSync(lastMessagePath, { force: true });
  }

  return {
    exitCode: result.status,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
    lastMessage,
  };
}

function isFilledMetrics(metrics: Partial<TrialMetrics>): boolean {
  return (
    (metrics.tool_calls ?? 0) > 0 ||
    (metrics.validate_runs ?? 0) > 0 ||
    (metrics.failed_attempts ?? 0) > 0 ||
    (metrics.files_read?.length ?? 0) > 0 ||
    (metrics.files_edited?.length ?? 0) > 0 ||
    Boolean(metrics.fix_summary?.trim())
  );
}

function extractMetrics(output: string, trial: Trial): TrialMetrics | null {
  const fencedMatches = [...output.matchAll(/```json\s*([\s\S]*?)```/gi)];

  for (const match of fencedMatches.reverse()) {
    try {
      const parsed = JSON.parse(match[1].trim()) as Partial<TrialMetrics>;
      if (parsed.trial !== trial && !parsed.entry_point?.includes(trial)) {
        continue;
      }
      if (!isFilledMetrics(parsed)) {
        continue;
      }
      return parsed as TrialMetrics;
    } catch {
      continue;
    }
  }

  const jsonLike = output.match(/\{[\s\S]*"trial"\s*:\s*"(generic|detailed)"[\s\S]*\}/);
  if (jsonLike) {
    try {
      const parsed = JSON.parse(jsonLike[0]) as Partial<TrialMetrics>;
      if (isFilledMetrics(parsed)) {
        return parsed as TrialMetrics;
      }
    } catch {
      return null;
    }
  }

  return null;
}

function runTrial(
  trial: (typeof trials)[number],
  agentCommand: string,
): TrialReport {
  const startedAt = new Date();
  resetConfig();

  const prompt = readFileSync(trial.promptPath, "utf-8");
  const agent = runAgent(agentCommand, prompt, trial.name);
  const agentOutput = [
    agent.lastMessage,
    agent.stdout,
    agent.stderr,
  ]
    .filter(Boolean)
    .join("\n")
    .trim();
  const validateExitCode = runValidate(trial.validateScript);
  const durationMs = Date.now() - startedAt.getTime();
  const metrics = extractMetrics(agentOutput, trial.name);

  return {
    trial: trial.name,
    started_at: startedAt.toISOString(),
    duration_ms: durationMs,
    agent_command: normalizeAgentCommand(agentCommand),
    agent_exit_code: agent.exitCode,
    validate_command: `pnpm ${trial.validateScript}`,
    validate_exit_code: validateExitCode,
    resolved: validateExitCode === 0,
    metrics: metrics
      ? { ...metrics, resolved: validateExitCode === 0 }
      : null,
    agent_output: agent.stdout,
    agent_error: agent.stderr,
    agent_last_message: agent.lastMessage,
  };
}

function main(): void {
  const { agent } = parseArgs();

  mkdirSync(reportsDir, { recursive: true });

  console.log(`Running benchmark with agent: ${agent}\n`);

  for (const trial of trials) {
    console.log(`=== ${trial.name} trial ===`);
    const report = runTrial(trial, agent);
    const reportPath = join(reportsDir, `${trial.name}.json`);

    writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);
    console.log(
      `Wrote ${reportPath} (resolved: ${report.resolved}, ${report.duration_ms}ms)\n`,
    );
  }

  console.log("Done. Compare reports/generic.json and reports/detailed.json.");
}

main();
