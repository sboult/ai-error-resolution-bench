import { Diagnostic, formatDiagnostic } from "nostics";

export function runValidate(
  loadAndValidate: () => unknown,
  entryPoint: string,
): never {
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
