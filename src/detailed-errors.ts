import { defineDiagnostics } from "nostics";
import {
  loadConfigFile,
  validateConfig,
  type AppConfig,
} from "./config-loader.js";

const diagnostics = defineDiagnostics({
  codes: {
    CONFIG_E001: {
      why: (p: { why: string }) => p.why,
      fix: (p: { howToFix: string }) => p.howToFix,
    },
  },
});

export function validateAppConfig(config: AppConfig): void {
  const errors = validateConfig(config);

  if (errors.length > 0) {
    const error = errors[0];
    throw diagnostics.CONFIG_E001({
      why: error.why,
      howToFix: error.howToFix,
      sources: ["src/app.config.json"],
    });
  }
}

export function loadAndValidateConfig(): AppConfig {
  const config = loadConfigFile();
  validateAppConfig(config);
  return config;
}
