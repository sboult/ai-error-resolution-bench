import { copyFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const CONFIG_DIR = dirname(fileURLToPath(import.meta.url));
const CONFIG_PATH = join(CONFIG_DIR, "app.config.json");
const BASELINE_CONFIG_PATH = join(CONFIG_DIR, "app.config.baseline.json");

export function ensureAppConfig(): void {
  if (!existsSync(CONFIG_PATH)) {
    resetAppConfig();
  }
}

export function resetAppConfig(): void {
  copyFileSync(BASELINE_CONFIG_PATH, CONFIG_PATH);
}
