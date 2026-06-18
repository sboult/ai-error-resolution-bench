import { describe, expect, it } from "vitest";
import { INVALID_CONFIG } from "../src/config-loader.js";
import {
  loadAndValidateConfig,
  validateAppConfig,
} from "../src/generic-errors.js";

describe("generic-errors with invalid config", () => {
  it("throws a vague error message", () => {
    expect(() => validateAppConfig(INVALID_CONFIG)).toThrow("Invalid config");
  });
});

describe("generic-errors with app config", () => {
  it("loads and validates app.config.json successfully", () => {
    expect(() => loadAndValidateConfig()).not.toThrow();
  });
});
