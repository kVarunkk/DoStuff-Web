import { act, fireEvent, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { goTo } from "@/lib/navigate"
import type { Session } from "@/lib/types"
import { setupSteps } from "@/pages/setup"
import { open } from "@/test/render"
import { fail, fakeServer, REPOS } from "@/test/server"

vi.mock("@/lib/navigate", () => ({ goTo: vi.fn() }))
beforeEach(() => vi.mocked(goTo).mockClear())
afterEach(() => vi.useRealTimers())

const SETTINGS = { model: "openai/gpt-x", permission_mode: "auto" as const, allow: [], max_turns: null }
const KEY = { provider: "openai", last4: "1234", created_at: "2026-12-01T00:00:00Z", updated_at: "2026-12-01T00:00:00Z" }

const row = (n: number, change: Partial<Session> = {}): Session => ({
  id: `s${n}`, title: `Session ${n}`, repo: "octocat/hello", base_branch: "trunk", branch: `dostuff/${n}`, model: "openai/gpt-x",
  status: "idle", error: null, pr_url: null, spent_usd: 0, created_at: "2026-12-15T00:00:00Z", updated_at: "2026-12-15T00:00:00Z", ...change,
})

describe("signing in", () => {
  it("shows what it is, and the button, at /", async () => {
    fakeServer({ "GET /auth/check": fail(401, "unauthorized"), "GET /sessions": fail(401, "unauthorized") })
    open("/")
    expect(await screen.findByRole("link", { name: /sign in with github/i })).toHaveAttribute("href", expect.stringContaining("/api/auth/github/login"))
    expect(goTo).not.toHaveBeenCalled()
  })
  it("sends any other page to sign in and back to itself", async () => {
    fakeServer({ "GET /auth/check": fail(401, "unauthorized"), "GET /me/repos": fail(401, "unauthorized") })
    open("/repos?x=1")
    await waitFor(() => expect(goTo).toHaveBeenCalledWith("/api/auth/github/login?return_to=%2Frepos%3Fx%3D1"))
  })
  it("has its own page for lost GitHub access, not an error on every request", async () => {
    fakeServer({ "GET /auth/check": fail(401, "github_reauth_required"), "GET /me/repos": fail(401, "github_reauth_required") })
    open("/repos")
    expect(await screen.findByRole("heading", { name: "GitHub access was lost" })).toBeVisible()
    expect(goTo).not.toHaveBeenCalled()
  })
  it("says why a sign-in didn't work", async () => {
    fakeServer()
    open("/signed-out?error=sign_in_cancelled")
    expect(await screen.findByRole("alert")).toHaveTextContent(/cancelled/i)
  })
  it("signs out with a full load of the signed-out page", async () => {
    const server = fakeServer({ "GET /sessions": { sessions: [] }, "POST /auth/logout": undefined })
    open("/")
    await userEvent.click(await screen.findByRole("button", { name: "Sign out" }))
    await waitFor(() => expect(goTo).toHaveBeenCalledWith("/signed-out"))
    expect(server.of("POST /auth/logout")).toHaveLength(1)
  })
})

it("has a page for addresses that don't exist", async () => {
  fakeServer()
  open("/nothing/here")
  expect(await screen.findByRole("heading", { name: /not found|no such page|nothing here/i })).toBeVisible()
})

describe("setup", () => {
  const keys = { keys: [KEY], providers: ["openai", "google"] }
  it("marks what is done", () => {
    expect(setupSteps(REPOS, keys, SETTINGS)).toEqual({ installed: true, key: true, model: true })
    expect(setupSteps({ ...REPOS, installations: [] }, { ...keys, keys: [] }, { ...SETTINGS, model: null })).toEqual({ installed: false, key: false, model: false })
  })
  it("wants a key for the chosen model's provider", () => {
    expect(setupSteps(REPOS, keys, { ...SETTINGS, model: "google/gemini" }).key).toBe(false)
  })
  it("links to the first session once all is done", async () => {
    fakeServer({ "GET /me/model-keys": keys, "GET /me/settings": SETTINGS })
    open("/setup")
    expect(await screen.findByRole("link", { name: "Start your first session" })).toHaveAttribute("href", "/sessions/new")
  })
})

it("asks GitHub again on /repos, so a repository installed a moment ago is there", async () => {
  const server = fakeServer()
  open("/repos")
  expect(await screen.findByText("octocat/hello")).toBeVisible()
  expect(server.of("GET /me/repos").some((one) => one.url.searchParams.get("fresh") === "true")).toBe(true)
})

describe("the list", () => {
  it("keeps loaded pages when it polls", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    let all = Array.from({ length: 25 }, (_, i) => row(100 - i))
    const server = fakeServer({
      "GET /sessions": (_: unknown, url: URL) => {
        const before = url.searchParams.get("before")
        const from = before ? all.findIndex((one) => one.id === before) + 1 : 0
        return { sessions: all.slice(from, from + 20) }
      },
    })
    open("/")
    fireEvent.click(await screen.findByRole("button", { name: "Show more" }))
    const list = within(screen.getByRole("main")) // the sidebar names the newest ones too
    await list.findByText("Session 76")
    all = [row(101, { status: "running" }), ...all]
    await act(() => vi.advanceTimersByTimeAsync(10_100))
    await list.findByText("Session 101")
    const names = list.getAllByRole("link", { name: /^Session \d+$/ }).map((link) => link.textContent)
    expect(names).toEqual(all.map((one) => one.title)) // none lost, none twice
    expect(server.of("GET /sessions").length).toBeGreaterThanOrEqual(4)
  })

  it("filters by status, in the address", async () => {
    const server = fakeServer({ "GET /sessions": { sessions: [] } })
    const { router } = open("/")
    await userEvent.selectOptions(await screen.findByRole("combobox"), "failed")
    expect(await screen.findByText("No session is failed.")).toBeVisible()
    expect(router.state.location.search).toBe("?status=failed")
    expect(server.of("GET /sessions").at(-1)!.url.searchParams.get("status")).toBe("failed")
  })

  it("asks before deleting, and says when the session still runs", async () => {
    const server = fakeServer({
      "GET /sessions": { sessions: [row(1, { status: "running" })] },
      "DELETE /sessions/s1": fail(409, "session_active", "Stop the session first."),
    })
    open("/")
    await userEvent.click(await screen.findByRole("button", { name: "Delete Session 1" }))
    expect(server.of("DELETE /sessions/s1")).toHaveLength(0)
    await userEvent.click(screen.getByRole("button", { name: "Delete session" }))
    expect(await within(screen.getByRole("dialog")).findByText("Stop the session first.")).toBeVisible()
  })
})

describe("a new session", () => {
  async function fill(text = "Fix the bug") {
    const prompt = await screen.findByLabelText("What should it do?")
    fireEvent.change(prompt, { target: { value: text } })
    return prompt
  }

  it.each([
    ["missing_model", "Choose a model", "/settings/agent"],
    ["missing_model_key", "Add a model key", "/settings/keys"],
    ["app_not_installed", "Install the GitHub App", "https://github.com/apps/x"],
  ])("on %s keeps the text and links to the fix", async (code, name, href) => {
    fakeServer({ "POST /sessions": fail(400, code, "Not yet.", { install_url: "https://github.com/apps/x" }) })
    open("/sessions/new?repo=octocat/hello")
    const prompt = await fill()
    await userEvent.click(screen.getByRole("button", { name: "Start session" }))
    expect(await screen.findByRole("link", { name: new RegExp(`^${name}`) })).toHaveAttribute("href", href)
    expect(prompt).toHaveValue("Fix the bug")
  })

  it("starts one session however often it is pressed, then goes there", async () => {
    let finish: (reply: unknown) => void = () => {}
    const server = fakeServer({ "POST /sessions": () => new Promise((resolve) => { finish = resolve }), "GET /sessions/new1": fail(404, "not_found") })
    const { router } = open("/sessions/new?repo=octocat/hello")
    const prompt = await fill()
    fireEvent.keyDown(prompt, { key: "Enter", ctrlKey: true })
    fireEvent.keyDown(prompt, { key: "Enter", ctrlKey: true })
    await waitFor(() => expect(server.of("POST /sessions")).toHaveLength(1))
    expect(server.of("POST /sessions")[0]!.body).toEqual({ repo: "octocat/hello", prompt: "Fix the bug" })
    finish({ id: "new1" })
    await waitFor(() => expect(router.state.location.pathname).toBe("/sessions/new1"))
    expect(server.of("POST /sessions")).toHaveLength(1)
  })

  it("doesn't send a prompt over 100 KB", async () => {
    const server = fakeServer()
    open("/sessions/new?repo=octocat/hello")
    await fill("é".repeat(60_000)) // 120,000 bytes
    await userEvent.click(screen.getByRole("button", { name: "Start session" }))
    expect(await screen.findByText(/over 100 KB/)).toBeVisible()
    expect(server.of("POST /sessions")).toHaveLength(0)
  })
})
