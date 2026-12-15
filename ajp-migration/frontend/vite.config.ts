import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "client", "src") } },
  root: path.resolve(import.meta.dirname, "client"),
  envDir: path.resolve(import.meta.dirname, "../.."),
  publicDir: path.resolve(import.meta.dirname, "client", "public"),
  server: { host: "0.0.0.0", port: 3000, allowedHosts: true },
  build: { outDir: path.resolve(import.meta.dirname, "dist"), emptyOutDir: true },
});
