import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// base "./" lets the built site run from any folder on a static host.
export default defineConfig({ base: "./", plugins: [react(), tailwindcss()] });
