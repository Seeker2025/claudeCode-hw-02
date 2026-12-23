import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    dir: "src",
    env: {
      DATABASE_URL: "file:./test.db",
    },
    globalSetup: ["./vitest.global-setup.ts"],
    setupFiles: ["./vitest.setup.ts"],
    fileParallelism: false,
  },
});
