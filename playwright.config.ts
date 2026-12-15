import { resolve } from "node:path"
import { defineConfig, devices } from "@playwright/test"

// The real server with GitHub, the model and the sandbox faked (../dostuff-server/tests/serve_fake.py), behind the dev
// server or, with E2E_FRONT=caddy, behind Caddy with the built files and their Content-Security-Policy.
const caddy = process.env.E2E_FRONT === "caddy"
const server = resolve(process.env.DOSTUFF_SERVER ?? "../dostuff-server")
const python = process.platform === "win32" ? ".venv\\Scripts\\python.exe" : ".venv/bin/python"
const mount = (from: string, to: string) => `--mount "type=bind,source=${resolve(from)},target=${to},readonly"`
const web = "http://localhost:5180"

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  workers: 4,
  forbidOnly: Boolean(process.env.CI),
  reporter: [["list"]],
  use: { baseURL: web, trace: "retain-on-failure" },
  projects: [
    { name: "chromium", use: devices["Desktop Chrome"] },
    { name: "firefox", use: devices["Desktop Firefox"] },
    { name: "webkit", use: devices["Desktop Safari"] },
  ],
  webServer: [
    {
      command: `${python} -m tests.serve_fake --port 8100 --web-url ${web}`, cwd: server, url: "http://127.0.0.1:8100/fake/mcp",
      reuseExistingServer: !process.env.CI, timeout: 180_000, gracefulShutdown: { signal: "SIGINT", timeout: 10_000 },
    },
    {
      command: caddy
        ? `npm run build && docker rm -f dostuff-web-e2e && docker run --rm --name dostuff-web-e2e -p 127.0.0.1:5180:5180 -e SITE=:5180 -e API=host.docker.internal:8100 -e ROOT=/srv ${mount("dist", "/srv")} ${mount("Caddyfile", "/etc/caddy/Caddyfile")} caddy:2-alpine`
        : "npx vite --port 5180",
      env: { DOSTUFF_API: "http://127.0.0.1:8100" }, url: web, reuseExistingServer: !caddy, timeout: 180_000,
    },
  ],
})
