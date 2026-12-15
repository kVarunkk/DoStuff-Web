// A stand-in for the server: routes by "METHOD /path", and everything that was asked of it.
import { vi } from "vitest"

type Reply = unknown | ((body: unknown, url: URL) => unknown)
export class Fail {
  readonly status: number
  readonly body: unknown
  constructor(status: number, body: unknown) {
    this.status = status
    this.body = body
  }
}
export const fail = (status: number, error: string, message?: string, extra: object = {}) =>
  new Fail(status, { error, ...(message ? { message } : {}), ...extra })

export const USER = { id: "u1", login: "octocat", avatar_url: null, created_at: "2026-12-01T00:00:00Z" }
export const REPOS = {
  install_url: "https://github.com/apps/dostuff-test/installations/new",
  installations: [{ id: 7, account: "octocat", repos: [{ full_name: "octocat/hello", default_branch: "trunk", private: true }] }],
}

export function fakeServer(routes: Record<string, Reply> = {}) {
  const all: Record<string, Reply> = { "GET /auth/check": undefined, "GET /me": USER, "GET /me/repos": REPOS, "GET /sessions": { sessions: [] }, ...routes }
  const asked: { route: string; url: URL; body: unknown }[] = []
  const fetch = vi.fn(async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = new URL(String(input), "http://localhost")
    const route = `${init.method ?? "GET"} ${url.pathname.replace(/^\/api/, "")}`
    const body: unknown = init.body ? JSON.parse(String(init.body)) : undefined
    asked.push({ route, url, body })
    if (!(route in all)) throw new Error(`nobody answers ${route}`)
    const reply = all[route]
    const value = await (typeof reply === "function" ? (reply as (body: unknown, url: URL) => unknown)(body, url) : reply)
    if (value instanceof Fail) return new Response(JSON.stringify(value.body), { status: value.status })
    return value === undefined ? new Response(null, { status: 204 }) : new Response(JSON.stringify(value), { status: 200 })
  })
  vi.stubGlobal("fetch", fetch)
  return {
    routes: all,
    asked,
    of: (route: string) => asked.filter((one) => one.route === route),
  }
}

/** The stream, driven by the test. */
export class FakeSocket {
  static made: FakeSocket[] = []
  static get last(): FakeSocket {
    return FakeSocket.made.at(-1)!
  }
  static install(): void {
    FakeSocket.made = []
    vi.stubGlobal("WebSocket", FakeSocket)
  }
  onopen: (() => void) | null = null
  onmessage: ((frame: { data: string }) => void) | null = null
  onclose: ((event: { code: number }) => unknown) | null = null
  closed = false
  readonly url: string
  constructor(url: string) {
    this.url = url
    FakeSocket.made.push(this)
  }
  get after(): number {
    return Number(new URL(this.url).searchParams.get("after"))
  }
  send(...messages: object[]): void {
    for (const message of messages) this.onmessage?.({ data: JSON.stringify(message) })
  }
  close(): void {
    this.closed = true
  }
}
