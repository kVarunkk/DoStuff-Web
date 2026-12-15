import { describe, expect, it } from "vitest"
import type { StreamMessage } from "@/lib/types"
import { answerable, caughtUp, isBusy, newFeed, reduce, type Feed } from "./feed"

/** Numbers messages as the server does; partials have no number. */
function log(...entries: [string, unknown?][]): StreamMessage[] {
  let n = 0
  return entries.map(([name, data]) => {
    if (name === "partial") return { type: "partial", event: "partial", data }
    if (name === "status") return { type: "status", n: ++n, ...(data as object) }
    if (name === "question") return { type: "question", n: ++n, question: data }
    if (name === "question_closed") return { type: "question_closed", n: ++n, ...(data as object) }
    return { type: "event", n: ++n, event: name, data, at: "2026-12-15T10:00:00Z" }
  })
}
const kinds = (feed: Feed) => feed.items.map((item) => item.kind)
const TURN = log(
  ["prompt", { prompt_id: "p1", text: "fix it" }], ["status", { status: "running" }], ["turn_started", {}],
  ["partial", "Loo"], ["partial", "Looking"], ["stream_end", ""], ["assistant", { text: "Looking", thought: "" }],
  ["tool_call", "read_file(path=a.py)"], ["tool_result", "read_file: line one\nline two"],
  ["usage", { prompt_tokens: 100, completion_tokens: 20, cost: 0.01 }],
  ["assistant", { text: "Fixed." }],
  ["turn_done", { prompt_id: "p1", result: "Fixed.", is_error: false, duration_s: 12, cost_usd: 0.01 }], ["status", { status: "idle" }],
)

describe("a plain turn", () => {
  const feed = reduce(newFeed(0, "queued"), TURN)
  it("draws each thing once", () => {
    expect(kinds(feed)).toEqual(["prompt", "reply", "tool", "reply", "done"]) // the result was streamed already
    expect(feed.items[2]).toMatchObject({ name: "read_file", label: "read_file(path=a.py)", result: "line one\nline two" })
    expect(feed.items[4]).toMatchObject({ outcome: "worked", seconds: 12, usd: 0.01 })
  })
  it("counts tokens, and ends ready", () => {
    expect([feed.tokensIn, feed.tokensOut, feed.usd, isBusy(feed), feed.turnsDone]).toEqual([100, 20, 0.01, false, 1])
  })
  it("is the same in one piece, message by message, and with everything sent twice", () => {
    expect(TURN.reduce((state, message) => reduce(state, [message]), newFeed(0, "queued"))).toEqual(feed)
    expect(reduce(feed, TURN.filter((message) => message.n))).toEqual(feed)
  })
})

describe("partials", () => {
  const upTo = (count: number) => reduce(newFeed(0, "idle"), TURN.slice(0, count))
  it("are replaced by the reply", () => {
    expect(upTo(5).streaming).toBe("Looking")
    const after = upTo(7)
    expect([after.streaming, after.items.at(-1)]).toEqual(["", expect.objectContaining({ kind: "reply", text: "Looking" })])
  })
  it("lose nothing when the connection drops in the middle of one", () => {
    const again = reduce(upTo(4), TURN.filter((message) => message.n)) // no partials in the log
    expect(again.items.filter((item) => item.kind === "reply").map((item) => "text" in item && item.text)).toEqual(["Looking", "Fixed."])
  })
  it("that come after their reply are dropped", () => {
    expect(reduce(upTo(7), [{ type: "partial", event: "partial", data: "Look" }]).streaming).toBe("")
  })
  it("are kept when the model is interrupted", () => {
    const feed = reduce(upTo(5), [{ type: "event", n: 99, event: "stream_interrupted", data: "x" }])
    expect(feed.items.at(-1)).toMatchObject({ kind: "reply", text: "Looking", interrupted: true })
  })
})

it("matches results to calls by name and agent, also when several run at once", () => {
  const feed = reduce(newFeed(0, "running"), log(
    ["prompt", { prompt_id: "p", text: "x" }], ["tool_call", "grep(a)"], ["tool_call", "grep(b)"], ["tool_call", "[agent: docs] grep(c)"],
    ["tool_result", "[agent: docs] grep: C"], ["tool_result", "grep: A"], ["tool_result", "grep: B"], ["tool_result", "odd without a call"],
  ))
  expect(feed.items.flatMap((item) => (item.kind === "tool" ? [`${item.agent}${item.label}=${item.result}`] : [])))
    .toEqual(["grep(a)=A", "grep(b)=B", "[agent: docs] grep(c)=C", "=odd without a call"])
})

it("says a cancelled turn was cancelled, and shows a result nothing streamed", () => {
  const feed = reduce({ ...newFeed(0, "running"), cancelling: true }, log(["turn_done", { result: "Cancelled by the user.", duration_s: 3 }]))
  expect(feed.items).toMatchObject([{ kind: "reply", text: "Cancelled by the user." }, { kind: "done", outcome: "cancelled" }])
  expect(feed.cancelling).toBe(false)
})

it("shows notices, one pull request once, and skips what it doesn't know", () => {
  const pr = ["pr", { url: "https://github.com/o/r/pull/3", number: 3 }] as [string, unknown]
  const feed = reduce(newFeed(0, "running"), log(
    ["work_saved", { branch: "dostuff/1" }], ["work_not_saved", { branch: "dostuff/1" }], pr, pr, ["from_the_future", { a: 1 }],
    ["hook", { event: "PreToolUse", tool: "rm", decision: "deny", reason: "no" }], ["job", { id: "j1", status: "exited" }],
    ["agent", { description: "docs", agent_type: "explore", status: "running" }], ["status", { status: "failed", error: "It broke." }],
  ))
  expect(feed.items.map((item) => ("text" in item ? item.text : item.kind))).toEqual([
    "Unpushed work was committed and pushed to dostuff/1 (or dostuff/1-saved-<time> if it had moved).",
    "Unpushed work on dostuff/1 could not be saved.", "pr", "Hook PreToolUse on rm: deny (no)", "Background job j1: exited",
    "Agent “docs” (explore): running", "Session failed: It broke.",
  ])
})

it("keeps track of what runs in the background", () => {
  const agent = { id: "a1", description: "docs", agent_type: "explore", background: true, started: 100 }
  const job = { id: "dev", uid: "u1", command: "npm run dev", started: 100 }
  const both = reduce(newFeed(0, "running"), log(
    ["agent", { ...agent, id: "a0", background: false, status: "running" }], // the turn waits for this one
    ["agent", { ...agent, status: "running" }], ["job", { ...job, status: "running" }],
  ))
  expect(both.tasks.map((task) => [task.target, task.id, task.name, task.startedAt])).toEqual([["agent", "a1", "docs", 100_000], ["job", "u1", "dev", 100_000]])
  const one = reduce(both, log(["agent", { ...agent, status: "completed", ended: 142 }], ["turn_started", { prompt_id: "", ended: ["docs"] }]).map((m) => ({ ...m, n: undefined })))
  expect(one.tasks.map((task) => task.id)).toEqual(["u1"])
  expect(one.items.slice(-2)).toMatchObject([{ text: "Agent “docs” (explore): completed after 42s" }, { text: "docs ended, so the agent goes on." }])
  expect(reduce(one, [{ type: "status", status: "stopped" }]).tasks).toEqual([])
  expect(reduce(one, [{ type: "event", event: "sandbox_asleep", data: {} }]).tasks).toEqual([])
})

describe("questions", () => {
  const ask = { id: "q1", kind: "approval", message: "rm x?" }
  it("open and close, with a line only for what is new", () => {
    const messages = log(["question", ask], ["question_closed", { id: "q1", reason: "answered" }])
    const past = reduce(newFeed(2, "running"), messages)
    expect([caughtUp(past), past.open, past.items]).toEqual([true, [], []])
    const live = reduce(newFeed(1, "running"), messages)
    expect(live.items).toMatchObject([{ kind: "note", text: "The question was answered elsewhere." }])
  })
  it("can be answered here unless they were cut short", () => {
    expect(answerable(ask)).toBe(true)
    expect(answerable({ ...ask, truncated: true })).toBe(false)
    expect(answerable({ id: "q", kind: "ask_user", questions: [] })).toBe(false)
    expect(answerable({ id: "q", kind: "from_the_future" })).toBe(false)
  })
})

it("survives data of the wrong shape", () => {
  const odd = [null, 7, "text", [], { text: { a: 1 } }]
  const names = ["prompt", "assistant", "tool_call", "tool_result", "diff", "hook", "usage", "turn_done", "pr", "agent", "job", "error"]
  let n = 0
  const feed = reduce(newFeed(0, "running"), names.flatMap((event) => odd.map((data) => ({ type: "event", n: ++n, event, data }))))
  expect(feed.lastN).toBe(names.length * odd.length)
})

it("takes 5,000 events in well under a second", () => {
  const many: StreamMessage[] = Array.from({ length: 5000 }, (_, i) => ({ type: "event", n: i + 1, event: i % 2 ? "tool_result" : "tool_call", data: i % 2 ? "bash: ok" : `bash(${i})` }))
  const started = performance.now()
  let feed = newFeed(5000, "running")
  for (let i = 0; i < many.length; i += 200) feed = reduce(feed, many.slice(i, i + 200))
  expect(feed.items).toHaveLength(2500)
  expect(performance.now() - started).toBeLessThan(800)
})
