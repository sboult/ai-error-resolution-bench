import { copyFileSync, existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export interface AppConfig {
  integrations: {
    github: {
      enabled: boolean;
      token?: string;
    };
  };
}

export interface ValidationError {
  path: string;
  expected: string;
  received: string;
  why: string;
  howToFix: string;
}

const srcDir = dirname(fileURLToPath(import.meta.url));
const configPath = join(srcDir, "app.config.json");
const baselineConfigPath = join(srcDir, "app.config.baseline.json");

export function ensureAppConfig(): void {
  if (!existsSync(configPath)) {
    resetAppConfig();
  }
}

export function resetAppConfig(): void {
  copyFileSync(baselineConfigPath, configPath);
}

export function loadConfigFile(): AppConfig {
  ensureAppConfig();
  const raw = readFileSync(configPath, "utf-8");
  return JSON.parse(raw) as AppConfig;
}

export function validateConfig(config: AppConfig): ValidationError[] {
  const errors: ValidationError[] = [];

  if (config.integrations.github.enabled) {
    const token = config.integrations.github.token;
    const isMissing =
      token === undefined ||
      token === null ||
      (typeof token === "string" && token.trim() === "");

    if (isMissing) {
      errors.push({
        path: "integrations.github.token",
        expected: "non-empty string",
        received: token === undefined ? "undefined" : JSON.stringify(token),
        why: "GitHub integration is enabled, but no token was provided.",
        howToFix:
          "Add integrations.github.token or set integrations.github.enabled to false.",
      });
    }
  }

  return errors;
}
