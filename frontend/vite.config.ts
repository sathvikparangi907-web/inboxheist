import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// The Live lab server (python -m api.main) listens on this computer only.
const proxy = { "/api": "http://127.0.0.1:8001" };

// base "./" lets the built site run from any folder, such as /inboxheist/ on GitHub Pages.
export default defineConfig({ base: "./", plugins: [react(), tailwindcss()], server: { proxy }, preview: { proxy } });
