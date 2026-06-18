import { copyFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const srcDir = dirname(fileURLToPath(import.meta.url));

export const appConfigPath = join(srcDir, "app.config.json");
export const appConfigBaselinePath = join(srcDir, "app.config.baseline.json");

/** Copy baseline config if the working config is missing (e.g. fresh clone). */
export function ensureAppConfig(): void {
  if (!existsSync(appConfigPath)) {
    copyFileSync(appConfigBaselinePath, appConfigPath);
  }
}

/** Reset working config to the broken baseline (between bench trials). */
export function resetAppConfig(): void {
  copyFileSync(appConfigBaselinePath, appConfigPath);
}
