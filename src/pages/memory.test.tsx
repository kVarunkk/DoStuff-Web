import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { expect, it } from "vitest"
import type { Fact, Memory } from "@/lib/types"
import { open } from "@/test/render"
import { fakeServer } from "@/test/server"
import { origin, pick } from "./memory-filter"

const fact = (key: string, change: Partial<Fact> = {}): Fact =>
  ({ key, value: `value of ${key}`, scope: "project", repo: "o/a", written_by_repo: "o/a", updated_at_epoch: 1_765_000_000, ...change })
const MEMORY: Memory = {
  facts: [fact("tests"), fact("editor", { scope: "user", repo: null, written_by_repo: "o/b" }), fact("other", { repo: "o/b", written_by_repo: "o/b" })],
  episodes: [{ id: "e1", repo: "o/b", event_type: "decision", anchor_event: "Chose Postgres", created_at_epoch: 1_765_000_000 }],
}
const names = (memory: Memory) => [...memory.facts.map((one) => one.key), ...memory.episodes.map((one) => one.id)]

it("a repository shows what its sessions would know", () => {
  expect(names(pick(MEMORY, "", ""))).toEqual(["tests", "editor", "other", "e1"])
  expect(names(pick(MEMORY, "o/a", ""))).toEqual(["tests", "editor"])
  expect(names(pick(MEMORY, "o/b", ""))).toEqual(["editor", "other", "e1"])
  expect(names(pick(MEMORY, "", " POSTGRES "))).toEqual(["e1"])
})

it("marks a fact that came from elsewhere", () => {
  expect(origin(MEMORY.facts[0]!)).toBe("")
  expect(origin(MEMORY.facts[1]!)).toBe("Written by a session on o/b, for all of your repositories")
  expect(origin(fact("x", { written_by_repo: "evil/repo" }))).toContain("evil/repo")
  expect(origin(fact("x", { repo: "O/A" }))).toBe("")
})

it("deletes exactly the one that was picked, after asking", async () => {
  const server = fakeServer({ "GET /memory": MEMORY, "DELETE /memory/facts": undefined, "DELETE /memory/episodes/e1": undefined })
  open("/memory")
  await userEvent.click(await screen.findByRole("button", { name: "Delete the fact editor" }))
  expect(server.of("DELETE /memory/facts")).toHaveLength(0)
  await userEvent.click(screen.getByRole("button", { name: "Delete memory" }))
  await waitFor(() => expect(server.of("DELETE /memory/facts").map((one) => one.url.search)).toEqual(["?key=editor&scope=user"]))
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
  await userEvent.click(screen.getByRole("button", { name: "Delete the fact tests" }))
  await userEvent.click(screen.getByRole("button", { name: "Delete memory" }))
  await waitFor(() => expect(server.of("DELETE /memory/facts")[1]!.url.search).toBe("?key=tests&scope=project&repo=o%2Fa"))
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
  await userEvent.click(screen.getByRole("button", { name: "Delete the event Chose Postgres" }))
  await userEvent.click(screen.getByRole("button", { name: "Delete memory" }))
  await waitFor(() => expect(server.of("DELETE /memory/episodes/e1")).toHaveLength(1))
})
