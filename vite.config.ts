import { fileURLToPath } from "node:url"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vitest/config"

// The server sees what it sees behind Caddy: `/api` is stripped, and the browser's `Origin` and `Host` are left alone
// (it checks the first on every changing request and every WebSocket).
const api = {
  target: process.env.DOSTUFF_API ?? "http://127.0.0.1:8000",
  changeOrigin: false,
  ws: true,
  rewrite: (path: string) => path.replace(/^\/api/, ""),
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: { host: "localhost", port: 5173, strictPort: true, proxy: { "/api": api } },
  build: { assetsInlineLimit: 0 }, // `data:` addresses are not allowed by the Content-Security-Policy
  test: {
    environment: "jsdom",
    globals: true,
    include: ["src/**/*.test.{ts,tsx}"],
    setupFiles: "src/test/setup.ts",
    restoreMocks: true,
  },
})
