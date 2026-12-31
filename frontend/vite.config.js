
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";

export default defineConfig({
  base: "/",
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) return;
          if (id.includes("/three/")) return "vendor-three";
          if (id.includes("/gsap/") || id.includes("/lenis/") || id.includes("/framer-motion/") || id.includes("/motion-dom/") || id.includes("/motion-utils/")) {
            return "vendor-motion";
          }
          if (id.includes("/lucide-react/")) return "vendor-icons";
          if (id.includes("/react-router") || id.includes("/react-dom/") || id.includes("/react/")) {
            return "vendor-react";
          }
          return "vendor-utils";
        },
      },
    },
  },
});