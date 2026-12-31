import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Relative base "./" works seamlessly both locally and under any GitHub Pages repo path
// (e.g., https://<user>.github.io/<repo-name>/) without hardcoding the repository name.
export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss()],
  build: {
    outDir: "dist",
    sourcemap: false,
  },
});
