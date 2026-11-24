
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
      "@untitledui/icons": path.resolve(import.meta.dirname, "./src/shims/untitledui-icons.jsx"),
      "react-aria-components": path.resolve(import.meta.dirname, "./src/shims/react-aria-components.jsx"),
    },
  },
});