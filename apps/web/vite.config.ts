import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // Override only in vite.benchmark.config.ts; production drops the URL gate.
  define: { __JAMZO_RUSH_DIAGNOSTIC_BUILD__: false },
  server: {
    proxy: {
      "/socket.io": { target: "http://127.0.0.1:3001", ws: true },
    },
  },
});
