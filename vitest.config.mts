import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// Tests de componentes e interacción (jsdom). Los E2E en navegador real viven
// en tests/e2e y corren con Playwright (pnpm test:e2e), no aquí.
export default defineConfig({
  plugins: [react()],
  resolve: { tsconfigPaths: true },
  test: {
    environment: "jsdom",
    setupFiles: ["./tests/unit/setup.ts"],
    include: ["tests/unit/**/*.test.{ts,tsx}"],
    css: false,
    restoreMocks: true,
  },
});
