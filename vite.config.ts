import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  base: process.env.VITE_BASE_PATH || "/mediquiz/",
  server: {
    port: 5173,
    host: "127.0.0.1",
    watch: {
      ignored: [
        "**/screenshots/**",
        "**/data/**",
        "**/.tmp/**",
        "**/*.tmpdir/**",
        "**/dist/**",
        "**/dist-server/**",
      ],
    },
  },
  optimizeDeps: {
    entries: ["index.html"],
  },
  build: {
    outDir: "dist",
    sourcemap: false,
    target: "es2020",
  },
});
