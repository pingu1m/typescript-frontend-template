import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  test: {
    projects: [
      {
        test: {
          name: "core",
          environment: "node",
          include: ["src/domain/**/*.test.ts", "src/app/**/*.test.ts", "scripts/**/*.test.ts"],
        },
      },
      {
        test: {
          name: "ui",
          environment: "jsdom",
          include: ["src/ui/**/*.test.{ts,tsx}"],
          setupFiles: ["src/ui/test-setup.ts"],
        },
      },
    ],
  },
});
