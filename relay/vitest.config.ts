import { defineConfig } from "vitest/config";

// Plain Node environment: the relay only uses web-standard APIs (fetch, streams),
// and every upstream call is mocked, so the workerd pool is not needed for unit tests.
export default defineConfig({
  test: { include: ["test/**/*.test.ts"], environment: "node" },
});
