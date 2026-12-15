import { fireEvent, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { goTo } from "@/lib/navigate"
import { choose, open } from "@/test/render"
import { fail, fakeServer } from "@/test/server"

vi.mock("@/lib/navigate", () => ({ goTo: vi.fn() }))
beforeEach(() => vi.mocked(goTo).mockClear())

const SECRET = "sk-very-secret-value"
const AT = "2026-12-01T00:00:00Z"

/** Nowhere a later visitor, an extension or a log could find it. */
function expectNoTrace(secret = SECRET) {
  expect(document.documentElement.outerHTML).not.toContain(secret)
  for (const input of document.querySelectorAll("input, textarea")) expect((input as HTMLInputElement).value).not.toContain(secret)
  expect(JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }) + window.location.href).not.toContain(secret)
}

describe("model keys", () => {
  const routes = { "GET /me/model-keys": { keys: [{ provider: "openai", last4: "1234", created_at: AT, updated_at: AT }], providers: ["openai", "google"] } }

  it("stores a key and forgets it", async () => {
    const server = fakeServer({ ...routes, "PUT /me/model-keys/google": undefined })
    open("/settings/keys")
    await userEvent.click(await screen.findByRole("button", { name: "Add key for google" }))
    await userEvent.type(screen.getByLabelText("API key for google"), SECRET)
    await userEvent.click(screen.getByRole("button", { name: "Save key" }))
    expect(await screen.findByText(/google accepted the key/)).toBeInTheDocument()
    expect(server.of("PUT /me/model-keys/google")[0]!.body).toEqual({ key: SECRET })
    expectNoTrace()
  })
  it.each([
    [400, "invalid_model_key", "openai refused this key."], [502, "provider_unreachable", "openai can't be reached."],
    [400, "unsupported_provider", "Not a provider."],
  ])("says %i %s, and forgets the key then too", async (status, code, message) => {
    fakeServer({ ...routes, "PUT /me/model-keys/openai": fail(status, code, message) })
    open("/settings/keys")
    await userEvent.click(await screen.findByRole("button", { name: "Replace the openai key" }))
    await userEvent.type(screen.getByLabelText("API key for openai"), SECRET)
    await userEvent.click(screen.getByRole("button", { name: "Save key" }))
    expect(await screen.findByText(message)).toBeInTheDocument()
    expectNoTrace()
  })
  it("asks before deleting", async () => {
    const server = fakeServer({ ...routes, "DELETE /me/model-keys/openai": undefined })
    open("/settings/keys")
    await userEvent.click(await screen.findByRole("button", { name: "Delete the openai key" }))
    expect(server.of("DELETE /me/model-keys/openai")).toHaveLength(0)
    await userEvent.click(screen.getByRole("button", { name: "Delete key" }))
    await waitFor(() => expect(server.of("DELETE /me/model-keys/openai")).toHaveLength(1))
  })
})

describe("agent settings", () => {
  const saved = { model: "openrouter/meta/llama-4", permission_mode: "ask", allow: ["run_shell(git *)"], max_turns: 40 }
  const routes = { "GET /me/settings": saved, "GET /me/model-keys": { keys: [], providers: ["openai", "openrouter"] } }

  it("sends all four fields whatever changed", async () => {
    const server = fakeServer({ ...routes, "PUT /me/settings": (body: unknown) => body })
    open("/settings/agent")
    expect(await screen.findByLabelText("Model")).toHaveValue("meta/llama-4")
    await choose(screen.getByLabelText("When the agent wants to do something"), "Auto")
    expect(screen.getByText(/The agent never asks/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Save settings" }))
    expect(await screen.findByText("Saved. New sessions use it.")).toBeInTheDocument()
    expect(server.of("PUT /me/settings")[0]!.body).toEqual({ ...saved, permission_mode: "auto" })
  })
  it("sends null for what is empty", async () => {
    const server = fakeServer({ ...routes, "PUT /me/settings": (body: unknown) => body })
    open("/settings/agent")
    await userEvent.clear(await screen.findByLabelText("Model"))
    await userEvent.clear(screen.getByLabelText("Most steps in one turn"))
    fireEvent.change(screen.getByLabelText("Allow list"), { target: { value: " a \n\n b" } })
    await userEvent.click(screen.getByRole("button", { name: "Save settings" }))
    await waitFor(() => expect(server.of("PUT /me/settings")[0]!.body).toEqual({ model: null, permission_mode: "ask", allow: ["a", "b"], max_turns: null }))
  })
})

describe("tokens", () => {
  const token = { id: "t1", name: "build", kind: "ci", last4: "abcd", created_at: AT, last_used_at: null, expires_at: null, current: false }
  const routes = { "GET /me/tokens": { tokens: [token, { ...token, id: "t2", name: null, kind: "web", current: true }] } }

  it("shows a new one once: it is gone after leaving the page", async () => {
    const server = fakeServer({ ...routes, "POST /me/tokens": { id: "t3", token: SECRET }, "GET /me/mcp-servers": { servers: [] } })
    open("/settings/tokens")
    await userEvent.type(await screen.findByLabelText("Name"), "nightly")
    await userEvent.click(screen.getByRole("button", { name: "Create token" }))
    expect(await screen.findByLabelText("The new token")).toHaveValue(SECRET)
    expect(server.of("POST /me/tokens")[0]!.body).toEqual({ name: "nightly", expires_in_days: 90 })
    await userEvent.click(screen.getByRole("link", { name: "MCP servers" }))
    await screen.findByText("No servers connected yet.")
    await userEvent.click(screen.getByRole("link", { name: "CI tokens" }))
    await screen.findByText("This browser")
    expectNoTrace()
  })
  it("can't end this browser's own, and asks before the others", async () => {
    const server = fakeServer({ ...routes, "DELETE /me/tokens/t1": undefined })
    open("/settings/tokens")
    const revoke = await screen.findByRole("button", { name: /^Revoke build/ })
    expect(screen.getAllByRole("button", { name: /^Revoke / })).toHaveLength(1)
    await userEvent.click(revoke)
    await userEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Revoke" }))
    await waitFor(() => expect(server.of("DELETE /me/tokens/t1")).toHaveLength(1))
  })
})

describe("app secrets", () => {
  const stored = { repo: "octocat/hello", name: "stripe", url: "https://api.stripe.com/v1", header: "Authorization: Bearer {key}", last4: "9999", created_at: AT, updated_at: AT }
  const PUT = "PUT /me/proxy-secrets/octocat/hello/stripe"

  async function add() {
    open("/settings/secrets")
    await screen.findByRole("heading", { name: "octocat/hello" })
    await userEvent.type(screen.getByLabelText("Repository"), "octocat/hello")
    await userEvent.type(screen.getByLabelText("Name"), "Stripe")
    await userEvent.type(screen.getByLabelText("Address"), "https://api.stripe.com/v1")
    await userEvent.type(screen.getByLabelText("Key"), SECRET)
    expect(screen.getByText("This replaces the secret that has this name.")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Replace secret" }))
  }

  it("says that it replaces, saves and forgets the key", async () => {
    const server = fakeServer({ "GET /me/proxy-secrets": { secrets: [stored] }, [PUT]: stored })
    await add()
    expect(await screen.findByText("Saved stripe for octocat/hello.")).toBeInTheDocument()
    expect(server.of(PUT)[0]!.body).toEqual({ url: stored.url, header: stored.header, key: SECRET })
    expectNoTrace()
  })
  it.each([
    ["invalid_secret", "The address must be https."], ["no_push_access", /You can't push to this repository/],
    ["app_not_installed", /isn't installed on this repository/],
  ])("says %s and keeps the rest of the form", async (code, text) => {
    fakeServer({ "GET /me/proxy-secrets": { secrets: [stored] }, [PUT]: fail(400, code, "The address must be https.") })
    await add()
    expect(await screen.findByText(text)).toBeInTheDocument()
    expect(screen.getByLabelText("Name")).toHaveValue("stripe")
    expectNoTrace()
  })
})

describe("MCP servers", () => {
  const server = { name: "notion", url: "https://mcp.notion.com/mcp", auth: "oauth", status: "signin_needed", updated_at: AT }
  const PUT = "PUT /me/mcp-servers/linear"
  async function fill(kind?: string) {
    open("/settings/mcp")
    const form = within(await screen.findByRole("form", { name: "Add a server" }))
    await userEvent.type(form.getByLabelText("Name"), "Linear")
    await userEvent.type(form.getByLabelText("Address"), "https://mcp.linear.app/mcp")
    if (kind) await choose(form.getByLabelText("How you sign in"), { key: "With a key", none: "It needs no sign-in" }[kind]!)
    return form
  }

  it("OAuth goes to the provider and comes back here", async () => {
    const fake = fakeServer({ "GET /me/mcp-servers": { servers: [] }, [PUT]: { ...server, name: "linear", signin_url: "https://linear.app/authorize?x" } })
    const form = await fill()
    await userEvent.click(form.getByRole("button", { name: "Add and sign in" }))
    await waitFor(() => expect(goTo).toHaveBeenCalledWith("https://linear.app/authorize?x"))
    expect(fake.of(PUT)[0]!.body).toEqual({ url: "https://mcp.linear.app/mcp", auth: "oauth", return_to: "/settings/mcp" })
  })
  it("OAuth that turns out not to be needed is a success", async () => {
    fakeServer({ "GET /me/mcp-servers": { servers: [] }, [PUT]: { ...server, name: "linear", auth: "none", status: "ready" } })
    const form = await fill()
    await userEvent.click(form.getByRole("button", { name: "Add and sign in" }))
    expect(await form.findByText(/Added linear, which needs no sign-in/)).toBeInTheDocument()
    expect(goTo).not.toHaveBeenCalled()
  })
  it("a key is sent with its header and forgotten", async () => {
    const fake = fakeServer({ "GET /me/mcp-servers": { servers: [] }, [PUT]: { ...server, name: "linear", auth: "key", status: "ready" } })
    const form = await fill("key")
    await userEvent.type(form.getByLabelText("Key"), SECRET)
    await userEvent.click(form.getByRole("button", { name: "Add server" }))
    expect(await form.findByText(/Added linear/)).toBeInTheDocument()
    expect(fake.of(PUT)[0]!.body).toEqual({ url: "https://mcp.linear.app/mcp", auth: "key", header: "Authorization: Bearer {key}", key: SECRET })
    expectNoTrace()
  })
  it.each([
    ["registration_unsupported", /add it with the key option/], ["discovery_failed", "It didn't work."], ["server_unreachable", "It didn't work."],
    ["invalid_server", "It didn't work."], ["too_many_servers", "It didn't work."],
  ])("says %s", async (code, text) => {
    fakeServer({ "GET /me/mcp-servers": { servers: [] }, [PUT]: fail(400, code, "It didn't work.") })
    const form = await fill("none")
    await userEvent.click(form.getByRole("button", { name: "Add server" }))
    expect(await form.findByText(text)).toBeInTheDocument()
  })
  it.each([
    ["?signed_in=notion", /Signed in to notion/], ["?error=not_completed&server=notion", /notion: The sign-in was not completed/],
    ["?error=from_the_future", /The sign-in didn't work/],
  ])("reads %s once", async (search, text) => {
    fakeServer({ "GET /me/mcp-servers": { servers: [server] } })
    const { router } = open(`/settings/mcp${search}`)
    expect(await screen.findByText(text)).toBeInTheDocument()
    await waitFor(() => expect(router.state.location.search).toBe(""))
  })
  it("signs in again, and asks before removing", async () => {
    const fake = fakeServer({
      "GET /me/mcp-servers": { servers: [server] }, "POST /me/mcp-servers/notion/signin": { signin_url: "https://notion.so/a" },
      "DELETE /me/mcp-servers/notion": undefined,
    })
    open("/settings/mcp")
    await userEvent.click(await screen.findByRole("button", { name: "Remove notion" }))
    await userEvent.click(screen.getByRole("button", { name: "Remove server" }))
    await waitFor(() => expect(fake.of("DELETE /me/mcp-servers/notion")).toHaveLength(1))
    await userEvent.click(screen.getByRole("button", { name: "Sign in again to notion" }))
    await waitFor(() => expect(goTo).toHaveBeenCalledWith("https://notion.so/a"))
    expect(fake.of("POST /me/mcp-servers/notion/signin")[0]!.body).toEqual({ return_to: "/settings/mcp" })
  })
})
