import { defineConfig } from "vite";
const proxy = { "/api": "http://backend:8000" };
export default defineConfig({ server: { proxy }, preview: { proxy } });
