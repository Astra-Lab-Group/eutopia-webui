import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The dev server proxies /api and /events to the interface server (eutopia-ui-server),
// which is a separate process: this build never touches the harness directly.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/api": "http://127.0.0.1:8000",
      "/events": "http://127.0.0.1:8000",
    },
  },
});
