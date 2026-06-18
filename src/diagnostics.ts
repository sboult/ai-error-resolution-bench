import { defineDiagnostics } from "nostics";

export const diagnostics = defineDiagnostics({
  codes: {
    CONFIG_E001: {
      why: (p: { why: string }) => p.why,
      fix: (p: { howToFix: string }) => p.howToFix,
    },
  },
});
