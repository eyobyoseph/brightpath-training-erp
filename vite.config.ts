import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";
import checker from "vite-plugin-checker";
// @ts-expect-error - No type declarations for custom plugin
import clearLogPlugin from "./dala-internal-vite-clear-log-plugin.js";

import dns from "node:dns";

dns.setDefaultResultOrder("verbatim");

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  plugins: [
    clearLogPlugin(),
    react(),
    tailwindcss(),
    // Type-checking only matters while developing; validate_build already runs
    // tsc, and the checker doubles the memory footprint of the prod build.
    ...(command === "serve" ? [checker({ typescript: true })] : []),
  ],
  server: {
    port: 3000,
    host: true,
    allowedHosts: true,
  },
  preview: {
    port: 3000,
    host: true,
    allowedHosts: true,
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    sourcemap: false,
    chunkSizeWarningLimit: 5000,
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          if (!id.includes("node_modules")) return undefined;
          if (id.includes("recharts") || id.includes("d3-")) return "charts";
          if (id.includes("framer-motion") || id.includes("motion-dom")) return "motion";
          if (id.includes("@supabase") || id.includes("@phosphor-icons"))
            return "platform";
          if (id.includes("react-router") || id.includes("@remix-run"))
            return "router";
          return "vendor";
        },
      },
    },
  },
}));