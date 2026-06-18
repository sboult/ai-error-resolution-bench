import {
  loadConfigFile,
  validateConfig,
  type AppConfig,
  type ValidationError,
} from "./config-loader.js";

function formatDetailedError(error: ValidationError): string {
  return [
    "Invalid config.",
    "",
    "File:",
    "  src/app.config.json",
    "",
    "Path:",
    `  ${error.path}`,
    "",
    "Expected:",
    `  ${error.expected}`,
    "",
    "Received:",
    `  ${error.received}`,
    "",
    "Why:",
    `  ${error.why}`,
    "",
    "How to fix:",
    `  ${error.howToFix}`,
  ].join("\n");
}

export function validateAppConfig(config: AppConfig): void {
  const errors = validateConfig(config);

  if (errors.length > 0) {
    throw new Error(formatDetailedError(errors[0]));
  }
}

export function loadAndValidateConfig(): AppConfig {
  const config = loadConfigFile();
  validateAppConfig(config);
  return config;
}
