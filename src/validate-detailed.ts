import { loadAndValidateConfig } from "./detailed-errors.js";
import { runValidate } from "./run-validate.js";

runValidate(loadAndValidateConfig, "detailed-errors");
