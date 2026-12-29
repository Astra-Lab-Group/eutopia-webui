import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";

// The build's own version: the package version, which the bundle carries as a literal so a
// surface can name the build it is running without asking the server
// (docs/reference/webui.md §Version and connection facts are on the main surface).
const { version } = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));

// The dev server proxies /api and /events to the interface server (eutopia-ui-server),
// which is a separate process: this build never touches the harness directly.
export default defineConfig({
  plugins: [react()],
  define: {
    __EUTOPIA_WEBUI_VERSION__: JSON.stringify(version),
  },
  server: {
    proxy: {
      "/api": "http://127.0.0.1:8000",
      "/events": "http://127.0.0.1:8000",
    },
  },
});
