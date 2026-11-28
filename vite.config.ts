import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// base "./" para que funcione en cualquier hosting estático (GitHub Pages, Vercel, Netlify).
export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss()],
});
