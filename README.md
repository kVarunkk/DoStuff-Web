# dostuff-web

The web app of dostuff's cloud mode: sign in with GitHub, start a session on a repository, watch it work, answer what it
asks, look at the changed files and open the pull request. The same sessions can be followed from the terminal.

It is a static single-page app (Vite, React, TypeScript). Everything else is done by `../dostuff-server`, which the
browser reaches on the same address under `/api`. The sign-in is an HttpOnly cookie: no code here ever sees a token.

## Develop

Node 22. Install once with `npm install`.

**With fakes**, no account or key needed. Docker must be running: it holds a throwaway database.

```powershell
# in ../dostuff-server
.venv\Scripts\python.exe -m tests.serve_fake
# here
npm run dev        # http://localhost:5173
```

You are signed in as `octocat` without GitHub. A word in the prompt picks what the pretend agent does: `approve`,
`batch`, `ask`, `long`, `background`, `remember`, `untrusted`, `break`; anything else is a short turn that changes files.

**With the real server**, run it as its README says, but with both addresses being this one:

```powershell
$env:PUBLIC_URL = "http://localhost:5173/api"
$env:WEB_APP_URL = "http://localhost:5173"
```

The GitHub App needs the matching URLs (`../dostuff-server/docs/github-app.md`, section 5). `DOSTUFF_API` points the dev
server at an API that isn't on `http://127.0.0.1:8000`.

## Check

```powershell
npm run lint
npm run typecheck
npm test                                      # units, no server
npx playwright install                        # once
npm run e2e                                   # Chromium, Firefox and WebKit against the fakes
$env:E2E_FRONT = "caddy"; npm run e2e         # the same against the production build behind Caddy, in Docker
```

Playwright starts the servers itself (ports 8100 and 5180). On Windows it can't stop the containers; the next run replaces
them, or: `docker rm -f dostuff-serve-fake-8100 dostuff-web-e2e`.

## Production

`npm run build` writes `dist/`. The `Caddyfile` serves it, passes `/api` on to the server with WebSockets, and sends the
Content-Security-Policy. It takes `SITE`, `API` and `ROOT` from the environment. The server runs with
`PUBLIC_URL=https://<site>/api` and `WEB_APP_URL=https://<site>`, and with `SANDBOX_URL` if sandboxes reach it elsewhere.

## Where things are

| Path | What |
|---|---|
| `src/lib/api.ts` | The only place that calls the server; turns its errors into sentences |
| `src/session/feed.ts` | Events in, transcript out: a pure reducer, so a reconnect loses and repeats nothing |
| `src/session/stream.ts`, `store.ts` | The WebSocket with its retries; queued messages, cancel, answers |
| `src/session/tasks.tsx` | Agents and shell jobs that run on next to the conversation |
| `src/components/shell.tsx` | The sidebar, a drawer below `lg`, and everything around a page |
| `src/styles.css` | Colours for both themes, fonts; the names are shadcn's |
| `src/components/ui/` | shadcn components on Base UI (`npx shadcn add <name>`, then import `cn` from `@/lib/cn`). Use these, not the browser's own controls |
| `src/components/markdown.tsx` | The only place where the agent's text becomes HTML |
| `src/lib/secret.ts` | Keys on their way to the server; never in a cache, in storage or in an address |

Text from the agent, the repository and memory is untrusted. Show it as plain text or through `Markdown`.
