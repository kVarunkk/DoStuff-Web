// One session's stream as state, with no page in it: the port of `dostuff/account/feed.py` and of what
// `cli_tui_cloud.py::_draw` shows (spec D5). A pure function of the messages, so a reload shows the same page.
import { fields, oneLine, printable, textOf } from "@/lib/text"
import type { Question, SessionStatus, StreamMessage } from "@/lib/types"

type Content =
  | { kind: "prompt"; text: string }
  | { kind: "reply"; text: string; interrupted?: boolean }
  | { kind: "tool"; agent: string; name: string; label: string; result: string | null }
  | { kind: "diff"; text: string }
  | { kind: "note"; tone: "plain" | "warn" | "bad"; text: string }
  | { kind: "done"; outcome: "worked" | "cancelled" | "failed"; seconds: number | null; usd: number | null }
  | { kind: "pr"; url: string; number: string }
export type Item = Content & { key: number }

export type Feed = {
  lastN: number
  target: number // the last message stored when watching began: until there, it is the past
  items: Item[]
  streaming: string // the reply being written, as far as it has come
  status: SessionStatus
  error: string
  open: Question[]
  active: boolean // a turn is running, or a prompt waits for one
  turnStartedAt: number | null
  turnsDone: number
  cancelling: boolean
  prompts: ReadonlySet<string> // ids of the prompts seen
  tokensIn: number
  tokensOut: number
  usd: number
  lastText: string // the last whole reply or error shown
  prompted: boolean
  lastAgent: string
}

export const ENDED: readonly SessionStatus[] = ["stopped", "failed"]
export const STARTING: readonly SessionStatus[] = ["queued", "starting"]

export function newFeed(target: number, status: SessionStatus, error: string | null = null): Feed {
  return {
    lastN: 0, target, items: [], streaming: "", status, error: error ?? "", open: [], active: false, turnStartedAt: null,
    turnsDone: 0, cancelling: false, prompts: new Set(), tokensIn: 0, tokensOut: 0, usd: 0, lastText: "",
    prompted: false, lastAgent: "",
  }
}

export const caughtUp = (feed: Feed): boolean => feed.lastN >= feed.target
export const isBusy = (feed: Feed): boolean => feed.active || feed.status === "running" || STARTING.includes(feed.status)

/** Whether this page can answer it: a question the server cut short can't be shown in full. */
export function answerable(question: Question): boolean {
  if (question.truncated) return false
  if (question.kind === "ask_user") return Array.isArray(question.questions) && question.questions.length > 0
  return question.kind === "approval" || (question.kind === "batch" && Array.isArray(question.messages))
}

export function reduce(feed: Feed, messages: readonly StreamMessage[]): Feed {
  if (messages.length === 0) return feed
  const next: Feed = { ...feed, items: feed.items.slice() }
  for (const message of messages) {
    if (typeof message.n === "number") {
      if (message.n <= next.lastN) continue // seen before the reconnect
      next.lastN = message.n
    }
    take(next, message)
  }
  return next
}

function add(feed: Feed, content: Content): void {
  feed.items.push({ ...content, key: (feed.items.at(-1)?.key ?? 0) + 1 })
}

function note(feed: Feed, text: string, tone: "plain" | "warn" | "bad" = "plain"): void {
  if (text) add(feed, { kind: "note", tone, text })
}

function take(feed: Feed, message: StreamMessage): void {
  switch (message.type) {
    case "partial": {
      // The whole reply so far. Not stored, so one can arrive after the reply it was part of.
      const text = message.event === "partial" ? printable(message.data) : ""
      if (text && (feed.streaming || !feed.lastText.startsWith(text))) feed.streaming = text
      break
    }
    case "status": {
      const status = String(message.status ?? "") as SessionStatus
      feed.status = status
      feed.error = oneLine(message.error)
      if (ENDED.includes(status) || status === "idle") {
        feed.active = false
        feed.streaming = ""
      }
      if (ENDED.includes(status) || feed.error) {
        note(feed, `Session ${oneLine(status)}${feed.error ? `: ${feed.error}` : "."}`, status === "failed" ? "bad" : "plain")
      }
      break
    }
    case "question": {
      const question = fields(message.question) as Question
      if (question.id && !feed.open.some((one) => one.id === question.id)) feed.open = [...feed.open, question]
      break
    }
    case "question_closed": {
      const id = String(message.id ?? "")
      if (!feed.open.some((one) => one.id === id)) break // answered here: the card is gone already
      feed.open = feed.open.filter((one) => one.id !== id)
      if (feed.lastN > feed.target && !feed.cancelling) {
        note(feed, message.reason === "answered" ? "The question was answered elsewhere." : "The question was cancelled.")
      }
      break
    }
    case "event":
      draw(feed, String(message.event ?? ""), message.data, message)
  }
}

// `[agent: name] ` starts what a subagent did
const CALL = /^(\[agent: [^\]]*\] )?([\w.:/-]+)(?=\(|$|\s)/
const RESULT = /^(\[agent: [^\]]*\] )?([\w.:/-]+?): ?([\s\S]*)$/

function finishTool(feed: Feed, text: string): void {
  const [, agent = "", name = "", result = text] = RESULT.exec(text) ?? []
  let found = -1
  for (let i = feed.items.length - 1; i >= 0; i--) {
    const item = feed.items[i]!
    if (item.kind === "prompt" || item.kind === "done") break
    if (item.kind === "tool" && item.result === null && item.name === name && item.agent === agent) found = i
  }
  const call = feed.items[found]
  if (call?.kind === "tool") feed.items[found] = { ...call, result }
  else add(feed, { kind: "tool", agent, name, label: name, result })
}

function amount(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0
}

function draw(feed: Feed, name: string, data: unknown, message: StreamMessage): void {
  const d = fields(data)
  const text = () => printable("text" in d ? d.text : textOf(data))
  switch (name) {
    case "prompt":
      feed.lastText = ""
      feed.prompted = feed.active = true
      feed.prompts = new Set(feed.prompts).add(String(d.prompt_id ?? ""))
      add(feed, { kind: "prompt", text: text() })
      break
    case "assistant":
      feed.streaming = ""
      if (text().trim()) {
        feed.lastText = text()
        add(feed, { kind: "reply", text: text() })
      }
      break
    case "tool_call": {
      const label = printable(textOf(data))
      const [whole = "", agent = "", tool = ""] = CALL.exec(label) ?? []
      feed.streaming = ""
      add(feed, { kind: "tool", agent, name: tool || whole || "tool", label: label.slice(agent.length), result: null })
      break
    }
    case "tool_result":
      finishTool(feed, printable(textOf(data)))
      break
    case "diff":
      add(feed, { kind: "diff", text: printable(textOf(data)) })
      break
    case "confirm":
      note(feed, printable(textOf(data)), "warn")
      break
    case "system":
      note(feed, printable(textOf(data)))
      break
    case "error":
      feed.lastText = printable(textOf(data))
      note(feed, feed.lastText, "bad")
      break
    case "hook": {
      const part = (key: string, before = "", after = "") => (d[key] ? `${before}${oneLine(d[key])}${after}` : "")
      note(feed, `${part("subagent", "[agent: ", "] ")}Hook ${oneLine(d.event)}${part("tool", " on ")}: ${oneLine(d.decision)}${part("reason", " (", ")")}`)
      break
    }
    case "usage":
      feed.tokensIn += amount(d.prompt_tokens)
      feed.tokensOut += amount(d.completion_tokens)
      feed.usd += amount(d.cost)
      break
    case "stream_interrupted":
      if (feed.streaming) add(feed, { kind: "reply", text: feed.streaming, interrupted: true })
      feed.streaming = ""
      break
    case "turn_started":
      if (!feed.prompted && feed.lastAgent) note(feed, `The agent continued: ${feed.lastAgent}`)
      feed.prompted = false
      feed.active = true
      feed.turnStartedAt = Date.parse(String(message.at ?? "")) || null
      break
    case "turn_done": {
      const result = d.result ? printable(textOf(d.result)).trim() : ""
      if (result && !feed.lastText.includes(result)) { // nothing streamed it: a cancel, a limit
        if (d.is_error) note(feed, result, "bad")
        else add(feed, { kind: "reply", text: result })
      }
      add(feed, {
        kind: "done",
        outcome: d.is_error ? "failed" : feed.cancelling ? "cancelled" : "worked",
        seconds: typeof d.duration_s === "number" ? d.duration_s : null,
        usd: amount(d.cost_usd) || null,
      })
      feed.streaming = ""
      feed.active = false
      feed.turnStartedAt = null
      feed.turnsDone += 1
      feed.cancelling = false
      break
    }
    case "agent":
      feed.lastAgent = oneLine(d.description)
      note(feed, `Agent “${feed.lastAgent}” (${oneLine(d.agent_type)}): ${oneLine(d.status)}`)
      break
    case "job":
      note(feed, `Background job ${oneLine(d.id)}: ${oneLine(d.status)}`)
      break
    case "pr": {
      const url = oneLine(d.url)
      if (!feed.items.some((item) => item.kind === "pr" && item.url === url)) {
        add(feed, { kind: "pr", url, number: oneLine(d.number ?? "?") })
      }
      break
    }
    case "work_saved": {
      const branch = oneLine(d.branch)
      note(feed, `Unpushed work was committed and pushed to ${branch} (or ${branch}-saved-<time> if it had moved).`)
      break
    }
    case "work_not_saved":
      note(feed, `Unpushed work on ${oneLine(d.branch)} could not be saved.`, "bad")
      break
    // anything newer is skipped, so an older page keeps working
  }
}
