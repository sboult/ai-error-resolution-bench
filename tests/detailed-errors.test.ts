import { describe, expect, it } from "vitest";
import { INVALID_CONFIG } from "../src/config-loader.js";
import {
  loadAndValidateConfig,
  validateAppConfig,
} from "../src/detailed-errors.js";

describe("detailed-errors with invalid config", () => {
  it("throws a rich diagnostic error message", () => {
    expect(() => validateAppConfig(INVALID_CONFIG)).toThrow(/Invalid config\./);

    try {
      validateAppConfig(INVALID_CONFIG);
    } catch (error) {
      const message = (error as Error).message;

      expect(message).toContain("File:");
      expect(message).toContain("src/app.config.json");
      expect(message).toContain("Path:");
      expect(message).toContain("integrations.github.token");
      expect(message).toContain("Expected:");
      expect(message).toContain("non-empty string");
      expect(message).toContain("Received:");
      expect(message).toContain("undefined");
      expect(message).toContain("Why:");
      expect(message).toContain(
        "GitHub integration is enabled, but no token was provided.",
      );
      expect(message).toContain("How to fix:");
      expect(message).toContain("integrations.github.token");
      expect(message).toContain("integrations.github.enabled");
    }
  });
});

describe("detailed-errors with app config", () => {
  it("loads and validates app.config.json successfully", () => {
    expect(() => loadAndValidateConfig()).not.toThrow();
  });
});
