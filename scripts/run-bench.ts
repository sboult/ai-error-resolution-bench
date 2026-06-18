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
import { resetAppConfig } from "../src/config-loader.js";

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

interface ComparisonRow {
  metric: string;
  generic: string;
  detailed: string;
  delta: string;
  winner: "generic" | "detailed" | "tie" | "n/a";
}

interface BenchmarkComparison {
  generic: Trial;
  detailed: Trial;
  rows: ComparisonRow[];
  summary: string;
  detailed_wins: number;
  generic_wins: number;
  ties: number;
}

function formatDuration(ms: number): string {
  if (ms < 1000) {
    return `${ms}ms`;
  }
  return `${(ms / 1000).toFixed(1)}s`;
}

function formatCount(value: number | undefined): string {
  return value === undefined ? "n/a" : String(value);
}

function compareNumeric(
  metric: string,
  genericValue: number | undefined,
  detailedValue: number | undefined,
  lowerIsBetter = true,
): ComparisonRow {
  if (genericValue === undefined || detailedValue === undefined) {
    return {
      metric,
      generic: formatCount(genericValue),
      detailed: formatCount(detailedValue),
      delta: "n/a",
      winner: "n/a",
    };
  }

  const delta = detailedValue - genericValue;
  let winner: ComparisonRow["winner"] = "tie";
  if (delta !== 0) {
    const detailedBetter = lowerIsBetter ? delta < 0 : delta > 0;
    winner = detailedBetter ? "detailed" : "generic";
  }

  let deltaLabel = "0";
  if (delta !== 0) {
    const pct =
      genericValue !== 0
        ? `, ${Math.round((Math.abs(delta) / genericValue) * 100)}%`
        : "";
    deltaLabel = `${delta > 0 ? "+" : ""}${delta}${pct}`;
  }

  return {
    metric,
    generic: String(genericValue),
    detailed: String(detailedValue),
    delta: deltaLabel,
    winner,
  };
}

function buildComparison(
  generic: TrialReport,
  detailed: TrialReport,
): BenchmarkComparison {
  const genericMetrics = generic.metrics;
  const detailedMetrics = detailed.metrics;

  const rows: ComparisonRow[] = [
    {
      metric: "resolved",
      generic: String(generic.resolved),
      detailed: String(detailed.resolved),
      delta:
        generic.resolved === detailed.resolved
          ? "same"
          : `${generic.resolved} → ${detailed.resolved}`,
      winner:
        generic.resolved === detailed.resolved
          ? "tie"
          : detailed.resolved
            ? "detailed"
            : generic.resolved
              ? "generic"
              : "tie",
    },
    {
      metric: "duration",
      generic: formatDuration(generic.duration_ms),
      detailed: formatDuration(detailed.duration_ms),
      delta: (() => {
        const delta = detailed.duration_ms - generic.duration_ms;
        if (delta === 0) return "0";
        const pct = Math.round(
          (Math.abs(delta) / generic.duration_ms) * 100,
        );
        return `${delta > 0 ? "+" : ""}${formatDuration(Math.abs(delta))} (${pct}% ${delta < 0 ? "faster" : "slower"})`;
      })(),
      winner:
        detailed.duration_ms === generic.duration_ms
          ? "tie"
          : detailed.duration_ms < generic.duration_ms
            ? "detailed"
            : "generic",
    },
    compareNumeric(
      "tool_calls",
      genericMetrics?.tool_calls,
      detailedMetrics?.tool_calls,
    ),
    compareNumeric(
      "validate_runs",
      genericMetrics?.validate_runs,
      detailedMetrics?.validate_runs,
    ),
    compareNumeric(
      "failed_attempts",
      genericMetrics?.failed_attempts,
      detailedMetrics?.failed_attempts,
    ),
    compareNumeric(
      "files_read",
      genericMetrics?.files_read?.length,
      detailedMetrics?.files_read?.length,
    ),
    compareNumeric(
      "files_edited",
      genericMetrics?.files_edited?.length,
      detailedMetrics?.files_edited?.length,
    ),
  ];

  const detailedWins = rows.filter((row) => row.winner === "detailed").length;
  const genericWins = rows.filter((row) => row.winner === "generic").length;
  const ties = rows.filter((row) => row.winner === "tie").length;

  let summary: string;
  if (detailedWins > genericWins) {
    summary = `Detailed errors performed better on ${detailedWins}/${rows.length} metrics.`;
  } else if (genericWins > detailedWins) {
    summary = `Generic errors performed better on ${genericWins}/${rows.length} metrics.`;
  } else {
    summary = `Results were mixed or tied across ${rows.length} metrics.`;
  }

  return {
    generic: generic.trial,
    detailed: detailed.trial,
    rows,
    summary,
    detailed_wins: detailedWins,
    generic_wins: genericWins,
    ties,
  };
}

function printComparison(comparison: BenchmarkComparison): void {
  const headers = ["metric", "generic", "detailed", "delta", "winner"];
  const tableRows = comparison.rows.map((row) => [
    row.metric,
    row.generic,
    row.detailed,
    row.delta,
    row.winner,
  ]);

  const widths = headers.map((header, index) =>
    Math.max(header.length, ...tableRows.map((row) => row[index].length)),
  );

  const formatRow = (cells: string[]) =>
    cells.map((cell, index) => cell.padEnd(widths[index])).join("  ");

  console.log("=== Benchmark comparison (detailed vs generic) ===\n");
  console.log(formatRow(headers));
  console.log(formatRow(widths.map((width) => "-".repeat(width))));
  for (const row of tableRows) {
    console.log(formatRow(row));
  }

  console.log(`\n${comparison.summary}`);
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

function compareFromDisk(): void {
  const genericPath = join(reportsDir, "generic.json");
  const detailedPath = join(reportsDir, "detailed.json");

  if (!existsSync(genericPath) || !existsSync(detailedPath)) {
    console.error("Missing reports/generic.json or reports/detailed.json.");
    process.exit(1);
  }

  const genericReport = JSON.parse(
    readFileSync(genericPath, "utf-8"),
  ) as TrialReport;
  const detailedReport = JSON.parse(
    readFileSync(detailedPath, "utf-8"),
  ) as TrialReport;
  const comparison = buildComparison(genericReport, detailedReport);

  writeFileSync(
    join(reportsDir, "comparison.json"),
    `${JSON.stringify(comparison, null, 2)}\n`,
  );
  printComparison(comparison);
  console.log(`\nWrote ${join(reportsDir, "comparison.json")}`);
}

function main(): void {
  if (process.argv.includes("--compare-only")) {
    compareFromDisk();
    return;
  }
  const { agent } = parseArgs();

  mkdirSync(reportsDir, { recursive: true });

  console.log(`Running benchmark with agent: ${agent}\n`);

  const reports: TrialReport[] = [];

  for (const trial of trials) {
    console.log(`=== ${trial.name} trial ===`);
    const report = runTrial(trial, agent);
    const reportPath = join(reportsDir, `${trial.name}.json`);

    writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);
    reports.push(report);
    console.log(
      `Wrote ${reportPath} (resolved: ${report.resolved}, ${report.duration_ms}ms)\n`,
    );
  }

  const genericReport = reports.find((report) => report.trial === "generic");
  const detailedReport = reports.find((report) => report.trial === "detailed");

  if (genericReport && detailedReport) {
    const comparison = buildComparison(genericReport, detailedReport);
    writeFileSync(
      join(reportsDir, "comparison.json"),
      `${JSON.stringify(comparison, null, 2)}\n`,
    );
    printComparison(comparison);
    console.log(`\nWrote ${join(reportsDir, "comparison.json")}`);
  }
}

main();
