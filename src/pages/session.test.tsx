import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { SessionDetail, Workspace } from "@/lib/types"
import { open } from "@/test/render"
import { FakeSocket, fail, fakeServer } from "@/test/server"

vi.mock("@/lib/navigate", () => ({ goTo: vi.fn() }))
beforeEach(() => FakeSocket.install())

const DETAIL: SessionDetail = {
  id: "s1", title: "Fix the bug", repo: "octocat/hello", base_branch: "trunk", branch: "dostuff/1", model: "openai/gpt-x", status: "idle",
  error: null, pr_url: null, spent_usd: 0, created_at: "2026-12-15T00:00:00Z", updated_at: "2026-12-15T00:00:00Z", question: null, last_event_n: 0,
}
const SPACE: Workspace = {
  source: "checkpoint", as_of: "2026-12-15T00:00:00Z", branch: "dostuff/1", base: "trunk", head: "abc", ahead: 1, pushed: true,
  files: [{ path: "a.py", status: "modified", additions: 2, deletions: 1, binary: false, uncommitted: true }],
  truncated: { files: false, commits: false }, compare_url: "https://github.com/octocat/hello/compare/trunk...dostuff/1",
}

async function live(change: Partial<SessionDetail> = {}, routes: Record<string, unknown> = {}, path = "/sessions/s1") {
  const server = fakeServer({ "GET /sessions/s1": { ...DETAIL, ...change }, "GET /sessions/s1/workspace": fail(404, "workspace_unavailable"), ...routes })
  const page = open(path)
  await waitFor(() => expect(FakeSocket.made.length).toBeGreaterThan(0))
  act(() => FakeSocket.last.onopen?.())
  return { server, ...page }
}
let n = 0
beforeEach(() => { n = 0 })
const send = (...messages: object[]) => act(async () => {
  FakeSocket.last.send(...messages.map((message) => ({ n: ++n, ...message })))
  await new Promise((resolve) => setTimeout(resolve, 60)) // the store draws in batches
})
const event = (name: string, data: unknown) => ({ type: "event", event: name, data })
const running = { type: "status", status: "running" }
const idle = { type: "status", status: "idle" }

it("shows nothing of the past until all of it is there", async () => {
  await live({ last_event_n: 2 })
  await send(event("prompt", { prompt_id: "p", text: "Do it" }))
  expect(within(screen.getByRole("log")).getByText("One moment")).toBeInTheDocument()
  await send(event("assistant", { text: "Done it" }))
  expect(screen.getByText("Do it")).toBeInTheDocument()
  expect(screen.getByText("Done it")).toBeInTheDocument()
})

it("says when there is no such session", async () => {
  fakeServer({ "GET /sessions/nope": fail(404, "not_found") })
  open("/sessions/nope")
  expect(await screen.findByText(/no such session/)).toBeInTheDocument()
})

describe("messages", () => {
  it("wait for the running turn, can be taken back, and go one per turn", async () => {
    const { server } = await live({ status: "running" }, { "POST /sessions/s1/messages": { prompt_id: "p2" } })
    await send(running)
    const box = screen.getByLabelText("Message")
    for (const text of ["first", "second", "third"]) {
      fireEvent.change(box, { target: { value: text } })
      fireEvent.keyDown(box, { key: "Enter", ctrlKey: true })
    }
    expect(server.of("POST /sessions/s1/messages")).toHaveLength(0)
    await userEvent.click(screen.getByRole("button", { name: "Remove queued message: second" }))
    await send(event("turn_done", { duration_s: 1 }), idle)
    await waitFor(() => expect(server.of("POST /sessions/s1/messages").map((one) => one.body)).toEqual([{ text: "first" }]))
    await send(event("prompt", { prompt_id: "p2", text: "first" }), running)
    expect(server.of("POST /sessions/s1/messages")).toHaveLength(1)
    await send(event("turn_done", { duration_s: 1 }), idle)
    await waitFor(() => expect(server.of("POST /sessions/s1/messages")).toHaveLength(2))
    expect(server.of("POST /sessions/s1/messages")[1]!.body).toEqual({ text: "third" })
  })

  it("that waited come back to the input after a cancel", async () => {
    const { server } = await live({ status: "running" }, { "POST /sessions/s1/cancel": undefined })
    await send(running)
    const box = screen.getByLabelText("Message")
    fireEvent.change(box, { target: { value: "later" } })
    fireEvent.keyDown(box, { key: "Enter", ctrlKey: true })
    await userEvent.click(screen.getByRole("button", { name: "Cancel turn" }))
    await send(event("turn_done", { result: "Cancelled.", duration_s: 1 }), idle)
    expect(box).toHaveValue("later")
    expect(server.of("POST /sessions/s1/messages")).toHaveLength(0)
  })

  it("keep their text when the server refuses them", async () => {
    await live({}, { "POST /sessions/s1/messages": fail(429, "rate_limited", "Too many requests.") })
    const box = screen.getByLabelText("Message")
    fireEvent.change(box, { target: { value: "again" } })
    await userEvent.click(screen.getByRole("button", { name: "Send" }))
    expect(await screen.findByText("Too many requests.")).toBeInTheDocument()
    expect(box).toHaveValue("again")
  })
})

describe("questions", () => {
  const ask = (question: object, answer: unknown = undefined) =>
    live({ status: "running" }, { "POST /sessions/s1/answer": answer }).then(async (page) => {
      await send(running, { type: "question", question: { id: "q1", ...question } })
      return page
    })
  const bodies = (server: ReturnType<typeof fakeServer>) => server.of("POST /sessions/s1/answer").map((one) => one.body)

  it.each([
    [{ kind: "approval", message: "rm x?", always_label: "rm" }, "Allow", "yes"],
    [{ kind: "approval", message: "rm x?", always_label: "rm" }, "Allow, and don't ask again this session for rm", "always"],
    [{ kind: "approval", message: "rm x?" }, "Deny", "no"],
    [{ kind: "batch", messages: ["a", "b"] }, "Allow all 2", "yes"],
    [{ kind: "batch", messages: ["a", "b"] }, "Review each one", "each"],
    [{ kind: "batch", messages: ["a", "b"] }, "Deny all", "no"],
  ])("%j answered with %s", async (question, button, answer) => {
    const { server } = await ask(question)
    await userEvent.type(screen.getByLabelText("Tell the agent something (optional)"), "careful")
    await userEvent.click(screen.getByRole("button", { name: button }))
    await waitFor(() => expect(bodies(server)).toEqual([{ question_id: "q1", answer, feedback: "careful" }]))
    expect(screen.queryByRole("button", { name: button })).not.toBeInTheDocument()
  })

  it("no 'always' when the server offers none", async () => {
    await ask({ kind: "approval", message: "rm x?" })
    expect(screen.queryByRole("button", { name: /again this session/ })).not.toBeInTheDocument()
  })

  it("ask_user: labels in their order, then what was typed", async () => {
    const { server } = await ask({
      kind: "ask_user", questions: [
        { question: "Which?", options: [{ label: "A" }, { label: "B" }, { label: "C" }], multi_select: true },
        { question: "One?", options: [{ label: "X" }, { label: "Y" }] },
        { question: "Why?" },
      ],
    })
    const button = screen.getByRole("button", { name: "Send answers" })
    await userEvent.click(screen.getByRole("checkbox", { name: "C" }))
    await userEvent.click(screen.getByRole("checkbox", { name: "A" }))
    await userEvent.type(screen.getByLabelText("Your own answer to: Which?"), "and D")
    await userEvent.click(screen.getByRole("radio", { name: "Y" }))
    expect(button).toBeDisabled()
    await userEvent.type(screen.getByLabelText("Answer to: Why?"), "because")
    await userEvent.click(button)
    await waitFor(() => expect(bodies(server)).toEqual([{ question_id: "q1", answers: ["A, C, and D", "Y", "because"] }]))
  })

  it("ask_user: no answer is only the question's id", async () => {
    const { server } = await ask({ kind: "ask_user", questions: [{ question: "Why?" }] })
    await userEvent.click(screen.getByRole("button", { name: "Don't answer" }))
    await waitFor(() => expect(bodies(server)).toEqual([{ question_id: "q1" }]))
  })

  it("closed in another window while typing: the card goes, with a line", async () => {
    await ask({ kind: "ask_user", questions: [{ question: "Why?" }] })
    await userEvent.type(screen.getByLabelText("Answer to: Why?"), "half an ans")
    await send({ type: "question_closed", id: "q1", reason: "answered" })
    expect(screen.queryByLabelText("Answer to: Why?")).not.toBeInTheDocument()
    expect(screen.getByText("The question was answered elsewhere.")).toBeInTheDocument()
  })

  it("already answered: the card goes; another error keeps it and what was typed", async () => {
    const { server } = await ask({ kind: "ask_user", questions: [{ question: "Why?" }] }, fail(409, "sandbox_offline", "The sandbox is offline."))
    const box = screen.getByLabelText("Answer to: Why?")
    await userEvent.type(box, "because")
    await userEvent.click(screen.getByRole("button", { name: "Send answer" }))
    expect(await screen.findByText("The sandbox is offline.")).toBeInTheDocument()
    expect(box).toHaveValue("because")
    server.routes["POST /sessions/s1/answer"] = fail(409, "already_answered")
    await userEvent.click(screen.getByRole("button", { name: "Send answer" }))
    await waitFor(() => expect(box).not.toBeInTheDocument())
  })

  it("cut short: shown, but not answerable", async () => {
    await ask({ kind: "approval", truncated: true, preview: "rm -rf the first part" })
    expect(screen.getByText("rm -rf the first part")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Allow" })).not.toBeInTheDocument()
  })
})

describe("changed files", () => {
  const diffs: Record<string, object> = {
    "a.py": { path: "a.py", status: "modified", binary: false, diff: "@@ -1 +1 @@\n-old\n+new" },
    "b.png": { path: "b.png", status: "added", binary: true, diff: "", reason: "binary" },
    "c.txt": { path: "c.txt", status: "modified", binary: false, diff: "", reason: "too_large" },
  }
  const files = [...SPACE.files, { ...SPACE.files[0]!, path: "b.png", binary: true }, { ...SPACE.files[0]!, path: "c.txt", old_path: "old.txt" }]

  it("shows one file's diff at a time, and why there is none", async () => {
    const { server } = await live({}, {
      "GET /sessions/s1/workspace": { ...SPACE, files, truncated: { files: true, commits: false } },
      "GET /sessions/s1/workspace/diff": (_: unknown, url: URL) => diffs[url.searchParams.get("path")!],
    }, "/sessions/s1?view=files")
    const panel = within(await screen.findByRole("region", { name: "Changed files" }))
    await userEvent.click(await panel.findByRole("button", { name: /a\.py.*not committed/ }))
    expect(await panel.findByText(/new/)).toBeInTheDocument()
    await userEvent.click(panel.getByRole("button", { name: /b\.png/ }))
    expect(await panel.findByText(/no text to compare/)).toBeInTheDocument()
    expect(panel.queryByLabelText("Diff of a.py")).not.toBeInTheDocument()
    await userEvent.click(panel.getByRole("button", { name: /old\.txt renamed to c\.txt/ }))
    expect(await panel.findByText(/too large/)).toBeInTheDocument()
    expect(panel.getByText(/There are more on the branch/)).toBeInTheDocument()
    expect(server.of("GET /sessions/s1/workspace/diff")).toHaveLength(3)
  })

  it("has a button only when there are some", async () => {
    await live({}, { "GET /sessions/s1/workspace": { ...SPACE, files: [] } })
    await waitFor(() => expect(screen.getByRole("button", { name: "Stop session" })).toBeInTheDocument())
    expect(screen.queryByRole("button", { name: /^Changes/ })).not.toBeInTheDocument()
    cleanup()
    FakeSocket.install()
    await live({}, { "GET /sessions/s1/workspace": { ...SPACE, files } })
    expect(await screen.findByRole("button", { name: /^Changes ?3$/ })).toBeInTheDocument()
  })

  it("is an empty state before the first change", async () => {
    await live({}, {}, "/sessions/s1?view=files")
    expect(await screen.findByText(/No changes yet/)).toBeInTheDocument()
    for (const alert of screen.queryAllByRole("alert")) expect(alert).toBeEmptyDOMElement()
  })

  it("is read again when a turn ends", async () => {
    const { server } = await live({}, { "GET /sessions/s1/workspace": SPACE })
    await waitFor(() => expect(server.of("GET /sessions/s1/workspace").length).toBeGreaterThan(0))
    await send(running)
    const before = server.of("GET /sessions/s1/workspace").length
    await send(event("turn_done", { duration_s: 1 }), idle)
    await waitFor(() => expect(server.of("GET /sessions/s1/workspace").length).toBeGreaterThan(before))
  })
})

describe("pull request", () => {
  it.each([
    ["nothing pushed", { pushed: false }, {}], ["nothing ahead", { ahead: 0 }, {}],
    ["one open already", {}, { pr_url: "https://github.com/octocat/hello/pull/1" }],
  ])("no button with %s", async (_, space, detail) => {
    const { server } = await live(detail, { "GET /sessions/s1/workspace": { ...SPACE, ...space } })
    await waitFor(() => expect(server.of("GET /sessions/s1/workspace").length).toBeGreaterThan(0))
    await send(idle)
    expect(screen.queryByRole("button", { name: "Open pull request" })).not.toBeInTheDocument()
  })

  it("is opened with the title, and linked afterwards", async () => {
    const url = "https://github.com/octocat/hello/pull/3"
    const { server } = await live({}, {
      "GET /sessions/s1/workspace": SPACE, "POST /sessions/s1/pr": fail(409, "no_changes", "There is nothing to merge."),
    })
    await userEvent.click(await screen.findByRole("button", { name: "Open pull request" }))
    const form = within(screen.getByRole("form", { name: "Open a pull request" }))
    expect(form.getByLabelText("Title")).toHaveValue("Fix the bug")
    await userEvent.type(form.getByLabelText("Description (optional)"), "Details")
    await userEvent.click(form.getByRole("button", { name: "Open pull request" }))
    expect(await form.findByText("There is nothing to merge.")).toBeInTheDocument()
    server.routes["POST /sessions/s1/pr"] = { url, number: 3 }
    server.routes["GET /sessions/s1"] = { ...DETAIL, pr_url: url }
    await userEvent.click(form.getByRole("button", { name: "Open pull request" }))
    expect(await screen.findByRole("link", { name: /Pull request/ })).toHaveAttribute("href", url)
    expect(server.of("POST /sessions/s1/pr")[1]!.body).toEqual({ title: "Fix the bug", body: "Details", draft: false })
  })
})

it("shows a long conversation from its end", async () => {
  await live({ last_event_n: 1000 })
  await send(...Array.from({ length: 1000 }, (_, i) => event("assistant", { text: `reply ${i}` })))
  expect(screen.getByText("reply 999")).toBeInTheDocument()
  expect(screen.queryByText("reply 100")).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole("button", { name: "Show earlier (800 more)" }))
  expect(screen.getByText("reply 600")).toBeInTheDocument()
})

it("stops only after asking", async () => {
  const { server } = await live({ status: "running" }, { "POST /sessions/s1/stop": undefined })
  await userEvent.click(screen.getByRole("button", { name: "Stop session" }))
  expect(server.of("POST /sessions/s1/stop")).toHaveLength(0)
  await userEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Stop session" }))
  await waitFor(() => expect(server.of("POST /sessions/s1/stop")).toHaveLength(1))
})

describe("text nobody vouches for", () => {
  const BAD = '<script>window.hacked=1</script><img src=x onerror="window.hacked=1"> [go](javascript:window.hacked=1) ![p](https://evil.example/p.png)'
  it("stays text in every event", async () => {
    const { container } = await live({ title: BAD, status: "running" })
    await send(
      event("prompt", { prompt_id: "p", text: BAD }), running, event("assistant", { text: BAD }), event("tool_call", `bash(${BAD})`),
      event("tool_result", `bash: ${BAD}`), event("diff", `+${BAD}`), event("error", BAD), event("hook", { event: BAD, decision: BAD, reason: BAD }),
      event("pr", { url: "javascript:window.hacked=1", number: 1 }), event("turn_done", { result: BAD, is_error: true }),
      { type: "question", question: { id: "q", kind: "approval", message: BAD, always_label: BAD } },
    )
    const main = container.querySelector("main")!
    expect(main.querySelectorAll("script, img")).toHaveLength(0)
    for (const link of main.querySelectorAll("a")) expect(link.getAttribute("href")).toMatch(/^(https?:|mailto:|\/)/)
    expect("hacked" in window).toBe(false)
  })
  it("one line of a megabyte is cut", async () => {
    const { container } = await live()
    await send(event("tool_call", "bash(x)"), event("tool_result", `bash: ${"x".repeat(1_000_000)}`), event("assistant", { text: "y".repeat(1_000_000) }))
    expect(container.textContent!.length).toBeLessThan(300_000)
  })
})
