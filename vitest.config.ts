import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts", "server/**/*.test.ts", "tools/**/*.test.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text", "html"],
      include: ["src/**/*.ts", "server/**/*.ts"],
      exclude: ["src/**/*.test.ts", "server/**/*.test.ts", "src/**/*.d.ts", "src/ui/**"],
      thresholds: {
        "src/cv/**": { statements: 90, branches: 80, functions: 85, lines: 90 },
        "src/solver/**": { statements: 85, branches: 70, functions: 75, lines: 85 },
      },
    },
  },
});
