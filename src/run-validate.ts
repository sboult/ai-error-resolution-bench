import { Diagnostic, formatDiagnostic } from "nostics";
import { ensureAppConfig } from "./app-config.js";

export function runValidate(
  loadAndValidate: () => unknown,
  entryPoint: string,
): never {
  ensureAppConfig();

  try {
    loadAndValidate();
    console.log(`OK — config is valid (${entryPoint}).`);
    process.exit(0);
  } catch (error) {
    if (error instanceof Diagnostic) {
      console.error(formatDiagnostic(error));
    } else {
      const message = error instanceof Error ? error.message : String(error);
      console.error(message);
    }
    process.exit(1);
  }
}
