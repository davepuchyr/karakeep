/// <reference types="vitest" />

import tsconfigPaths from "vite-tsconfig-paths";
import { defineConfig } from "vitest/config";

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [tsconfigPaths({ skip: (dir) => dir === ".claude" })],
  // The shared tsconfig sets "jsx": "preserve" for Next.js; the Oxc transformer
  // (Vite 8 / Vitest 4) can't transform JSX in that mode, so component tests
  // need the automatic runtime here.
  oxc: { jsx: { runtime: "automatic" } },
  test: {
    alias: {
      "@/*": "./*",
    },
  },
});
