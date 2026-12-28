import { defineConfig } from "vitest/config";
import fs from "node:fs";
import path from "node:path";

// Next skips .env.local when NODE_ENV is "test", so read it here for the integration tests.
function readEnvFile(file: string): Record<string, string> {
  if (!fs.existsSync(file)) return {};
  const out: Record<string, string> = {};
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return out;
}

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      "server-only": path.resolve(import.meta.dirname, "tests/stubs/server-only.ts"),
    },
  },
  test: {
    include: ["tests/**/*.test.ts", "src/**/*.test.ts"],
    env: readEnvFile(path.join(import.meta.dirname, ".env.local")),
    testTimeout: 60000,
    hookTimeout: 60000,
  },
});
