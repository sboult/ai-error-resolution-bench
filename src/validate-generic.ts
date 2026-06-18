import { loadAndValidateConfig } from "./generic-errors.js";
import { runValidate } from "./run-validate.js";

runValidate(loadAndValidateConfig, "generic-errors");
