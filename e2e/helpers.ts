import { randomBytes } from "node:crypto"
import { expect, test as base, type Page } from "@playwright/test"

export const KEY = "sk-fake-model-key-0123456789"

/** Every test is its own user, so tests can run side by side. Anything the page logs as an error fails the test. */
export const test = base.extend<{ login: string; complaints: string[] }>({
  login: async ({ context, baseURL }, use) => {
    const login = `u${randomBytes(6).toString("hex")}`
    await context.addCookies([{ name: "fake_user", value: login, url: baseURL! }])
    await use(login)
  },
  complaints: [async ({ page }, use) => {
    const complaints: string[] = []
    page.on("pageerror", (error) => complaints.push(String(error)))
    page.on("console", (message) => {
      if (/content.security.policy|refused to/i.test(message.text())) complaints.push(message.text())
    })
    await use(complaints)
    expect(complaints).toEqual([])
  }, { auto: true }],
})

export async function signIn(page: Page, to = "/") {
  await page.goto(`/api/auth/github/login?return_to=${encodeURIComponent(to)}`)
  await expect(page.getByRole("button", { name: /^(Sign out|Open the menu)$/ }).first()).toBeVisible() // a phone has the menu
}

/** Key and model stored through the API, as the setup test does through the pages. */
export async function ready(page: Page, to = "/", permission_mode = "auto") {
  await signIn(page)
  const origin = new URL(page.url()).origin
  const put = async (path: string, data: object) =>
    expect((await page.request.put(`/api${path}`, { data, headers: { origin } })).ok()).toBe(true)
  await put("/me/model-keys/openai", { key: KEY })
  await put("/me/settings", { model: "openai/gpt-4o-mini", permission_mode })
  await page.goto(to)
}

export async function startSession(page: Page, login: string, prompt: string) {
  await page.goto(`/sessions/new?repo=${login}/hello`)
  await page.getByLabel("What should it do?").fill(prompt)
  await page.getByRole("button", { name: "Start session" }).click()
  await expect(page).toHaveURL(/\/sessions\/[0-9a-f-]{36}$/)
}

export const transcript = (page: Page) => page.getByRole("log", { name: "Transcript" })
export { expect }
