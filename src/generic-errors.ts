import {
  loadConfigFile,
  validateConfig,
  type AppConfig,
} from "./config-loader.js";

export function validateAppConfig(config: AppConfig): void {
  const errors = validateConfig(config);

  if (errors.length > 0) {
    throw new Error("Invalid config");
  }
}

export function loadAndValidateConfig(): AppConfig {
  const config = loadConfigFile();
  validateAppConfig(config);
  return config;
}
