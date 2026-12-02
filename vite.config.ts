import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// base relativa: il sito funziona su GitHub Pages in qualunque sottocartella (es. utente.github.io/pisa-db/).
// Il routing usa l'hash (#/persona/...) quindi non servono regole di fallback lato server.
export default defineConfig({
  base: "./",
  plugins: [react()],
  build: {
    outDir: "dist",
    chunkSizeWarningLimit: 5000,
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
});
