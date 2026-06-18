import { Diagnostic, formatDiagnostic } from "nostics";
import { resetAppConfig } from "./config-loader.js";
import { loadAndValidateConfig as loadDetailed } from "./detailed-errors.js";
import { loadAndValidateConfig as loadGeneric } from "./generic-errors.js";

type Trial = "generic" | "detailed";

const loaders: Record<Trial, () => unknown> = {
  generic: loadGeneric,
  detailed: loadDetailed,
};

function runValidate(trial: Trial): never {
  try {
    loaders[trial]();
    console.log(`OK — config is valid (${trial}-errors).`);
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

const [command, trialArg] = process.argv.slice(2);

if (command === "reset") {
  resetAppConfig();
  console.log("Reset src/app.config.json from src/app.config.baseline.json");
  process.exit(0);
}

if (command === "validate" && (trialArg === "generic" || trialArg === "detailed")) {
  runValidate(trialArg);
}

console.error("Usage: tsx src/cli.ts validate generic|detailed");
console.error("       tsx src/cli.ts reset");
process.exit(1);
