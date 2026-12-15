import AxeBuilder from "@axe-core/playwright"
import type { Page, WebSocketRoute } from "@playwright/test"
import { expect, KEY, ready, signIn, startSession, test, transcript } from "./helpers"

test("from signing in to a pull request, all in the browser", async ({ page, login }) => {
  await page.goto("/")
  await page.getByRole("link", { name: "Sign in with GitHub" }).click()
  await page.goto("/setup")
  await expect(page.getByText("Not done")).toHaveCount(2)

  await page.getByRole("link", { name: "Add a key" }).click()
  await page.getByRole("button", { name: "Add key for openai" }).click()
  await page.getByLabel("API key for openai").fill("sk-bad-key")
  await page.getByRole("button", { name: "Save key" }).click()
  await expect(page.getByRole("alert").filter({ hasText: /openai/i })).toBeVisible()
  await page.getByLabel("API key for openai").fill(KEY)
  await page.getByRole("button", { name: "Save key" }).click()
  await expect(page.getByText(/openai accepted the key/)).toBeVisible()

  await page.getByRole("link", { name: "Agent", exact: true }).click()
  await page.getByLabel("Provider").selectOption("openai")
  await page.getByLabel("Model").fill("gpt-4o-mini")
  await page.getByRole("button", { name: "Save settings" }).click()
  await expect(page.getByText("Saved. New sessions use it.")).toBeVisible()

  await page.goto("/setup")
  await page.getByRole("link", { name: "Start your first session" }).click()
  await page.getByLabel("Repository").fill(`${login}/hello`)
  await page.getByLabel("What should it do?").fill("\n  Add a /health route\nwith a test")
  await page.getByLabel("What should it do?").press("Control+Enter")
  await expect(page.getByRole("heading", { level: 1, name: "Add a /health route" })).toBeVisible()
  await expect(transcript(page).getByText("Done. GET /health now answers 200.")).toBeVisible()
  await expect(transcript(page).getByText(/^Worked for/)).toBeVisible()

  await page.getByRole("button", { name: "4 changed files" }).click()
  const files = page.getByRole("region", { name: "Changed files" })
  await files.getByRole("button", { name: /routes\.py/ }).click()
  await expect(files.getByText("new = 2")).toBeVisible()

  await page.getByRole("button", { name: "Open pull request" }).click()
  const form = page.getByRole("form", { name: "Open a pull request" })
  await expect(form.getByLabel("Title")).toHaveValue("Add a /health route")
  await form.getByRole("button", { name: "Open pull request" }).click()
  await expect(page.getByRole("link", { name: /^Pull request #\d+/ }).first()).toHaveAttribute("href", new RegExp(`^https://github.com/${login}/hello/pull/`))

  await page.goto("/")
  await expect(page.getByRole("link", { name: "Add a /health route" })).toBeVisible()
  await page.getByRole("button", { name: "Sign out" }).click()
  await expect(page).toHaveURL(/signed-out/)
  await page.goto("/")
  await expect(page.getByRole("link", { name: "Sign in with GitHub" })).toBeVisible()
})

test("questions: an approval, a batch and ask_user, then a follow-up", async ({ page, login }) => {
  await ready(page)
  await startSession(page, login, "approve this")
  await expect(page.getByRole("heading", { name: "Allow this?" })).toBeVisible()
  await expect(page.getByText("Run `rm -rf build`?")).toBeVisible()
  await page.getByRole("button", { name: "Allow", exact: true }).click()
  await expect(transcript(page).getByText("You answered yes.")).toBeVisible()

  await page.getByLabel("Message").fill("now batch")
  await page.getByRole("button", { name: "Send" }).click()
  await page.getByRole("button", { name: "Deny all" }).click()
  await expect(transcript(page).getByText("You answered no.")).toBeVisible()

  await page.getByLabel("Message").fill("now ask")
  await page.getByRole("button", { name: "Send" }).click()
  await page.getByLabel("SQLite").check()
  await page.getByLabel("Answer to: What should it be called?").fill("notes")
  await page.getByRole("button", { name: "Send answers" }).click()
  await expect(transcript(page).getByText("You chose SQLite and notes.")).toBeVisible()
})

test("a second window that answers closes the question in the first", async ({ page, login, context }) => {
  await ready(page)
  await startSession(page, login, "approve this")
  await expect(page.getByRole("heading", { name: "Allow this?" })).toBeVisible()
  const other = await context.newPage()
  await other.goto(page.url())
  await other.getByRole("button", { name: "Deny", exact: true }).click()
  await expect(page.getByRole("heading", { name: "Allow this?" })).toBeHidden()
  await expect(transcript(page).getByText("You answered no.")).toBeVisible()
})

test("a connection that breaks in the middle of a turn loses nothing and repeats nothing", async ({ page, login }) => {
  const sockets: WebSocketRoute[] = []
  await page.routeWebSocket(/\/stream\?/, (socket) => {
    socket.connectToServer()
    sockets.push(socket)
  })
  await ready(page)
  await startSession(page, login, "a long one")
  for (const step of [5, 20, 35]) {
    await expect(transcript(page).getByText(`step ${step}`, { exact: true })).toBeVisible()
    await sockets.at(-1)!.close({ code: 1011 })
  }
  await expect(transcript(page).getByText("Counted to 60.")).toBeVisible({ timeout: 30_000 })
  expect(sockets.length).toBeGreaterThanOrEqual(4)
  const steps = await transcript(page).locator("summary").allInnerTexts()
  expect(steps.map((text) => Number(/step (\d+)/.exec(text)?.[1]))).toEqual(Array.from({ length: 60 }, (_, i) => i + 1))
  await page.reload()
  await expect(transcript(page).getByText("Counted to 60.")).toHaveCount(1)
})

test("cancel gives back what was queued, stop asks, and a message starts it again", async ({ page, login }) => {
  await ready(page)
  await startSession(page, login, "a long one")
  await expect(transcript(page).getByText("step 2", { exact: true })).toBeVisible()
  await page.getByLabel("Message").fill("and then this")
  await page.getByRole("button", { name: "Queue message" }).click()
  await page.getByRole("button", { name: "Cancel turn" }).click()
  await expect(transcript(page).getByText(/^Cancelled after/)).toBeVisible()
  await expect(page.getByLabel("Message")).toHaveValue("and then this")

  await page.getByRole("button", { name: "Stop session" }).click()
  await page.getByRole("dialog").getByRole("button", { name: "Stop session" }).click()
  await expect(page.getByText("A message starts a new sandbox on the saved branch.")).toBeVisible()
  await page.getByRole("button", { name: "Send" }).click()
  await expect(transcript(page).getByText("Done. GET /health now answers 200.")).toBeVisible()

  await page.getByRole("button", { name: "Stop session" }).click()
  await page.getByRole("dialog").getByRole("button", { name: "Stop session" }).click()
  await expect(page.getByText("A message starts a new sandbox on the saved branch.")).toBeVisible()
  await page.goto("/")
  await page.getByRole("button", { name: "Delete a long one" }).click()
  await page.getByRole("button", { name: "Delete session" }).click()
  await expect(page.getByText(/No sessions yet/)).toBeVisible()
})

test("in a long session only the transcript scrolls, not the page around it", async ({ page, login }) => {
  await ready(page)
  await startSession(page, login, "a long one")
  await expect(transcript(page).getByText("Counted to 60.")).toBeVisible({ timeout: 30_000 })
  await page.getByLabel("Message").fill("and a follow-up") // its label for screen readers is far down the transcript
  await page.getByRole("button", { name: "Send" }).click()
  await expect(transcript(page).getByText("Done. GET /health now answers 200.")).toBeVisible()
  const scrolls = (selector: string) => page.locator(selector).evaluate((box) => box.scrollHeight - box.clientHeight)
  expect(await scrolls("[role=log]")).toBeGreaterThan(100)
  expect([await scrolls("main"), await scrolls("html")]).toEqual([0, 0])
  await page.getByRole("button", { name: /changed file/i }).click()
  expect([await scrolls("main"), await scrolls("html")]).toEqual([0, 0])
})

test("a session that fails says why", async ({ page, login }) => {
  await ready(page)
  await startSession(page, login, "break now")
  await expect(page.getByRole("alert").filter({ hasText: "out of memory" })).toBeVisible()
})

test("memory is seen and deleted", async ({ page, login }) => {
  await ready(page)
  await startSession(page, login, "remember this")
  await expect(transcript(page).getByText("Remembered.")).toBeVisible()
  await page.getByRole("link", { name: "Memory" }).click()
  await expect(page.getByText(`Written by a session on ${login}/hello, for all of your repositories`)).toBeVisible()
  await page.getByRole("button", { name: "Delete the fact test_command" }).click()
  await page.getByRole("button", { name: "Delete memory" }).click()
  await expect(page.getByRole("heading", { name: "Facts (0)" })).toBeVisible()
})

test("an MCP server is connected with its own sign-in, and comes back ready", async ({ page, request }) => {
  const { url } = await (await request.get("http://127.0.0.1:8100/fake/mcp")).json() as { url: string }
  await signIn(page, "/settings/mcp")
  await page.getByLabel("Name").fill("notes")
  await page.getByLabel("Address").fill(url)
  await page.getByRole("button", { name: "Add and sign in" }).click()
  await expect(page.getByText("Signed in to notes. Cloud sessions can use its tools.")).toBeVisible()
  await expect(page).toHaveURL(/\/settings\/mcp$/)
  await expect(page.getByText("Ready")).toBeVisible()
  await page.getByRole("button", { name: "Remove notes" }).click()
  await page.getByRole("button", { name: "Remove server" }).click()
  await expect(page.getByText("No servers connected yet.")).toBeVisible()
})

test("text nobody vouches for never runs, and the page stays usable", async ({ page, login }) => {
  const asked: string[] = []
  page.on("request", (request) => asked.push(request.url()))
  await ready(page)
  await startSession(page, login, "untrusted <img src=x onerror=window.hacked=1>")
  await expect(transcript(page).getByText(/^Worked for/)).toBeVisible()
  for (const tool of await transcript(page).locator("summary").all()) await tool.click()
  await page.getByRole("button", { name: /^Changed files|changed file/ }).click()
  await page.goto("/memory")
  await expect(page.getByRole("heading", { name: "Facts (1)" })).toBeVisible()
  await page.goto("/")
  await expect(page.getByRole("link", { name: /^untrusted <img/ })).toBeVisible()
  expect(await page.evaluate(() => "hacked" in window)).toBe(false)
  expect(asked.filter((url) => url.includes("evil.example"))).toEqual([])
})

test("no key stays in the browser", async ({ page, login }) => {
  const secret = "sk-fake-secret-to-look-for"
  async function expectNoTrace() {
    const found = await page.evaluate((text) => {
      const inputs = [...document.querySelectorAll("input, textarea")].map((input) => (input as HTMLInputElement).value)
      return [document.documentElement.outerHTML, ...inputs, JSON.stringify(localStorage), JSON.stringify(sessionStorage), location.href,
        JSON.stringify(history.state)].some((place) => place.includes(text))
    }, secret)
    expect(found).toBe(false)
  }
  await signIn(page, "/settings/keys")
  await page.getByRole("button", { name: "Add key for openai" }).click()
  await page.getByLabel("API key for openai").fill(secret)
  await page.getByRole("button", { name: "Save key" }).click()
  await expect(page.getByText(/openai accepted the key/)).toBeVisible()
  await expectNoTrace()

  await page.getByRole("link", { name: "App secrets" }).click()
  await expect(page.getByRole("heading", { name: "App secrets" })).toBeVisible()
  await page.getByLabel("Repository").fill(`${login}/hello`)
  await page.getByLabel("Name").fill("stripe")
  await page.getByLabel("Address").fill("https://api.stripe.com/v1")
  await page.getByLabel("Key", { exact: true }).fill(secret)
  await page.getByRole("button", { name: "Save secret" }).click()
  await expect(page.getByText(`Saved stripe for ${login}/hello.`)).toBeVisible()
  await expectNoTrace()

  await page.getByRole("link", { name: "CI tokens" }).click()
  await expect(page.getByRole("heading", { name: "CI tokens" })).toBeVisible()
  await page.getByLabel("Name").fill("nightly")
  await page.getByRole("button", { name: "Create token" }).click()
  const token = await page.getByLabel("The new token").inputValue()
  await page.getByRole("link", { name: "Agent", exact: true }).click()
  await page.getByRole("link", { name: "CI tokens" }).click()
  await expect(page.getByText("This browser")).toBeVisible()
  expect(await page.content()).not.toContain(token)
  expect(await page.evaluate(() => document.cookie)).not.toContain("dostuff_session")
})

test("on a phone a session can be read and answered", async ({ page, login }) => {
  await page.setViewportSize({ width: 375, height: 700 })
  await ready(page)
  await startSession(page, login, "approve this")
  await page.getByRole("button", { name: "Allow", exact: true }).click()
  await expect(transcript(page).getByText("You answered yes.")).toBeVisible()
  await page.getByLabel("Message").fill("change a file")
  await page.getByRole("button", { name: "Send" }).click()
  await page.getByRole("button", { name: "4 changed files" }).click()
  await expect(page.getByRole("region", { name: "Changed files" })).toBeVisible()
  for (const path of [page.url(), "/", "/sessions/new", "/repos", "/memory", "/setup", "/settings/keys", "/settings/agent", "/settings/mcp", "/settings/secrets", "/settings/tokens"]) {
    await page.goto(path)
    await expect(page.locator("main")).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(375)
  }
})

test("with the keyboard alone", async ({ page, login, browserName }) => {
  test.skip(browserName === "webkit", "Safari tabs to links only when the user turns that on")
  await ready(page)
  const tabTo = async (name: RegExp, key = "Tab") => {
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press(key)
      const focused = await page.evaluate(() => {
        const element = document.activeElement as HTMLElement | null
        return element?.getAttribute("aria-label") ?? (element as HTMLInputElement | null)?.labels?.[0]?.textContent ?? element?.textContent ?? ""
      })
      if (name.test(focused)) return
    }
    throw new Error(`Tab never reached ${name}`)
  }
  await tabTo(/^New session/)
  await page.keyboard.press("Enter")
  await expect(page.getByRole("heading", { name: "New session" })).toBeVisible()
  await tabTo(/^Repository$/)
  await page.keyboard.type(`${login}/hello`)
  await page.keyboard.press("Escape") // the browser's list of suggestions
  await tabTo(/What should it do/)
  await page.keyboard.type("approve this")
  await page.keyboard.press("Control+Enter")
  await expect(page.getByRole("heading", { name: "Allow this?" })).toBeVisible()
  await tabTo(/^Allow$/)
  await page.keyboard.press("Enter")
  await expect(transcript(page).getByText("You answered yes.")).toBeVisible()
  await expect(page.getByLabel("Message")).toBeFocused()
  await tabTo(/^Stop session/, "Shift+Tab")
  await page.keyboard.press("Enter")
  await expect(page.getByRole("dialog")).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(page.getByRole("dialog")).toBeHidden()
})

async function expectAccessible(page: Page, where: string) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()
  expect(violations.map((one) => `${where}: ${one.id} ${one.nodes.map((node) => node.target.join(" ")).join(", ")}`)).toEqual([])
}

for (const theme of ["dark", "light"]) {
  test(`the ${theme} pages pass the accessibility check`, async ({ page, login }) => {
    test.slow() // a dozen pages, each checked whole
    await page.addInitScript((value) => localStorage.setItem("theme", value), theme)
    await page.goto("/")
    await expect(page.getByRole("link", { name: "Sign in with GitHub" })).toBeVisible()
    await expectAccessible(page, "signed out")
    await ready(page)
    await startSession(page, login, "change a file")
    await expect(transcript(page).getByText(/^Worked for/)).toBeVisible()
    await page.getByRole("button", { name: "4 changed files" }).click()
    await page.getByRole("region", { name: "Changed files" }).getByRole("button", { name: /routes\.py/ }).click()
    await page.getByLabel("Message").fill("now ask")
    await page.getByRole("button", { name: "Send" }).click()
    await expect(page.getByRole("button", { name: "Send answers" })).toBeVisible()
    await expectAccessible(page, "session")
    for (const path of ["/", "/sessions/new", "/repos", "/memory", "/setup", "/settings/keys", "/settings/agent", "/settings/mcp", "/settings/secrets", "/settings/tokens"]) {
      await page.goto(path)
      await expect(page.locator("main h1")).toBeVisible()
      await expect(page.getByText("Loading…")).toHaveCount(0)
      await expectAccessible(page, path)
    }
  })
}

test("the served pages carry their safety headers", async ({ request }) => {
  test.skip(process.env.E2E_FRONT !== "caddy", "only Caddy sends them")
  const page = await request.get("/sessions/some/deep/address")
  expect(page.status()).toBe(200)
  expect(page.headers()["content-security-policy"]).toContain("frame-ancestors 'none'")
  expect(page.headers()["content-security-policy"]).not.toContain("unsafe")
  expect(page.headers()["x-content-type-options"]).toBe("nosniff")
  expect(page.headers()["referrer-policy"]).toBe("no-referrer")
  expect((await request.get("/assets/nothing.js")).status()).toBe(404)
  expect((await request.get("/api/me")).status()).toBe(401)
})
