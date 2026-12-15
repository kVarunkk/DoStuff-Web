import { describe, expect, it, vi } from "vitest"
import { fail, fakeServer } from "@/test/server"
import { api, ApiError, sentence, signInUrl } from "./api"

async function errorOf(work: Promise<unknown>): Promise<ApiError> {
  return work.then(() => Promise.reject(new Error("it worked")), (error: ApiError) => error)
}

describe("errors", () => {
  it("shows the server's sentence, and keeps what came with it", async () => {
    fakeServer({ "POST /sessions": fail(403, "some_code", "Install the app.", { install_url: "https://x" }) })
    const error = await errorOf(api("POST", "/sessions", { body: {} }))
    expect([error.status, error.code, error.extra.install_url, sentence(error)]).toEqual([403, "some_code", "https://x", "Install the app."])
  })
  it("says the code when there is no sentence", async () => {
    fakeServer({ "GET /me": fail(418, "teapot") })
    expect(sentence(await errorOf(api("GET", "/me")))).toBe("The server couldn't do that (teapot).")
  })
  it("turns a list of problems into words, without the JSON", async () => {
    fakeServer({ "PUT /me/settings": fail(422, "invalid_request", undefined, { details: [{ loc: ["body", "model"], msg: "Value error, must be provider/model" }] }) })
    expect(sentence(await errorOf(api("PUT", "/me/settings")))).toBe("The server refused it. model: must be provider/model.")
  })
  it("copes with a proxy's HTML page and with no network", async () => {
    vi.stubGlobal("fetch", async () => new Response("<html>Bad gateway</html>", { status: 502 }))
    expect(sentence(await errorOf(api("GET", "/me")))).toMatch(/can't be reached/)
    vi.stubGlobal("fetch", async () => { throw new TypeError("Failed to fetch") })
    expect((await errorOf(api("GET", "/me"))).code).toBe("unreachable")
  })
  it("doesn't tell people in a browser to use a command's option", () => {
    const error = new ApiError(400, "discovery_failed", "It published no metadata. If it takes a key, add it with --header.")
    expect(sentence(error)).toBe("It published no metadata. If it takes a key, add it with the key option.")
  })
  it("never shows what a bug in the page said", () => {
    expect(sentence(new TypeError("x is undefined"))).not.toContain("undefined")
  })
})

it("leaves unset query values out and encodes the rest", async () => {
  const server = fakeServer({ "GET /memory": {} })
  await api("GET", "/memory", { query: { repo: undefined, key: "a&b=c" } })
  expect(server.asked[0]!.url.search).toBe("?key=a%26b%3Dc")
})

it("keeps a whole address in return_to", () => {
  expect(signInUrl("/sessions/1?view=files&x=1")).toBe("/api/auth/github/login?return_to=%2Fsessions%2F1%3Fview%3Dfiles%26x%3D1")
})
