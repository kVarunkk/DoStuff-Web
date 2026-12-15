// What the session page shows and does, outside React: the feed, the prompts waiting for a turn, and the actions.
import { api, ApiError, segment, sentence } from "@/lib/api"
import type { Answer, SessionDetail, StreamMessage } from "@/lib/types"
import { caughtUp, ENDED, isBusy, newFeed, reduce, type Feed, type Task } from "./feed"
import { watch, type Verdict } from "./stream"

const FLUSH_MS = 40 // messages that arrive together are drawn together
export const MAX_PROMPT_BYTES = 100 * 1024

export type Queued = { id: number; text: string }
export type SessionView = {
  feed: Feed
  connection: "connecting" | "live" | "reconnecting" | "signed_out" | "gone"
  draft: string
  queue: Queued[]
  sending: boolean // posted, and its prompt not yet seen in the stream
  problem: string
}

export function promptProblem(text: string): string {
  return new TextEncoder().encode(text).length > MAX_PROMPT_BYTES
    ? `That is over ${MAX_PROMPT_BYTES / 1024} KB. Put long material in a file in the repository and name it.`
    : ""
}

export class SessionStore {
  readonly id: string
  private view: SessionView
  private readonly listeners = new Set<() => void>()
  private readonly incoming: StreamMessage[] = []
  private flushTimer: ReturnType<typeof setTimeout> | undefined
  private stopWatching: (() => void) | undefined
  private awaited = "" // the id of the prompt sent last, until the stream has it
  private queueIds = 0
  private readonly questionAtStart: string | null
  private readonly onError: (error: unknown) => void

  constructor(session: SessionDetail, onError: (error: unknown) => void = () => {}) {
    this.id = session.id
    this.onError = onError
    this.questionAtStart = session.question?.id ?? null
    this.view = {
      feed: newFeed(session.last_event_n, session.status, session.error),
      connection: "connecting", draft: "", queue: [], sending: false, problem: "",
    }
  }

  // ── for React ─────────────────────────────────────────────────────────────

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }
  snapshot = (): SessionView => this.view

  private set(change: Partial<SessionView>): void {
    this.view = { ...this.view, ...change }
    for (const listener of this.listeners) listener()
  }

  // ── the stream ────────────────────────────────────────────────────────────

  start = (): (() => void) => {
    this.stopWatching = watch(this.id, {
      after: () => {
        this.flush()
        return this.view.feed.lastN
      },
      message: (message) => {
        this.incoming.push(message)
        this.flushTimer ??= setTimeout(this.flush, FLUSH_MS)
      },
      state: (connection) => this.set({ connection }),
      diagnose: this.diagnose,
      ended: (connection) => this.set({ connection }),
    })
    return () => {
      this.stopWatching?.()
      clearTimeout(this.flushTimer)
      this.flushTimer = undefined
    }
  }

  private diagnose = async (): Promise<Verdict> => {
    try {
      await api("GET", "/auth/check")
      await api("GET", `/sessions/${segment(this.id)}`)
    } catch (error) {
      if (error instanceof ApiError && error.needsSignIn) {
        this.onError(error)
        return "signed_out"
      }
      if (error instanceof ApiError && error.status === 404) return "gone"
    }
    return "retry"
  }

  private flush = (): void => {
    clearTimeout(this.flushTimer)
    this.flushTimer = undefined
    if (this.incoming.length === 0) return
    const before = this.view.feed
    let feed = reduce(before, this.incoming.splice(0))
    if (!caughtUp(before) && caughtUp(feed)) {
      // An answer that was sent but hasn't reached the sandbox yet: the log still has its question open
      feed = { ...feed, open: feed.open.filter((question) => question.id === this.questionAtStart || feed.lastN > feed.target) }
    }
    const change: Partial<SessionView> = { feed }
    if (this.awaited && feed.prompts.has(this.awaited)) {
      this.awaited = ""
      change.sending = false
    }
    const stopped = ENDED.includes(feed.status) && !ENDED.includes(before.status)
    const cancelled = before.cancelling && !feed.cancelling
    if ((stopped || cancelled) && this.view.queue.length > 0) {
      // Cancelling stops the work, not just the turn that happened to be running: what waited goes back to the input
      change.draft = [...this.view.queue.map((queued) => queued.text), this.view.draft].filter((text) => text.trim()).join("\n\n")
      change.queue = []
    }
    if (stopped) change.feed = { ...feed, cancelling: false }
    this.set(change)
    void this.sendNext()
  }

  // ── what a user does ──────────────────────────────────────────────────────

  setDraft = (draft: string): void => this.set({ draft, problem: "" })

  /** Sends the draft, or lets it wait for the running turn (TUI D4: no steering). */
  submit = (): void => {
    const text = this.view.draft.trim()
    if (!text) return
    const problem = promptProblem(text)
    if (problem) {
      this.set({ problem })
      return
    }
    this.set({ draft: "", problem: "", queue: [...this.view.queue, { id: ++this.queueIds, text }] })
    void this.sendNext()
  }

  unqueue = (id: number): void => this.set({ queue: this.view.queue.filter((queued) => queued.id !== id) })

  private async sendNext(): Promise<void> {
    const { feed, queue, sending } = this.view
    const [next, ...rest] = queue
    if (!next || sending || isBusy(feed) || !caughtUp(feed)) return
    this.set({ sending: true, queue: rest })
    try {
      const { prompt_id } = await api<{ prompt_id: string }>("POST", `/sessions/${segment(this.id)}/messages`, { body: { text: next.text } })
      if (this.view.feed.prompts.has(prompt_id)) this.set({ sending: false })
      else this.awaited = prompt_id
    } catch (error) {
      this.onError(error)
      const { draft, queue: waiting } = this.view
      this.set({
        sending: false, problem: sentence(error), queue: [],
        draft: [next.text, ...waiting.map((queued) => queued.text), draft].filter((text) => text.trim()).join("\n\n"),
      })
    }
  }

  cancel = async (): Promise<void> => {
    if (this.view.feed.cancelling) return
    this.set({ feed: { ...this.view.feed, cancelling: true }, problem: "" })
    try {
      await api("POST", `/sessions/${segment(this.id)}/cancel`)
    } catch (error) {
      this.onError(error)
      this.set({ feed: { ...this.view.feed, cancelling: false }, problem: sentence(error) })
    }
  }

  /** Ends one background agent or job. Its end comes through the stream. */
  stopTask = (task: Task): Promise<void> =>
    this.ask(`/sessions/${segment(this.id)}/tasks/stop`, { target: task.target, id: task.id })

  /** The turn goes on without what it waits for, which keeps running (the terminal's Ctrl+B). */
  toBackground = (): Promise<void> => this.ask(`/sessions/${segment(this.id)}/tasks/background`)

  private async ask(path: string, body?: object): Promise<void> {
    this.set({ problem: "" })
    try {
      await api("POST", path, body ? { body } : {})
    } catch (error) {
      this.onError(error)
      this.set({ problem: sentence(error) })
    }
  }

  stop = async (): Promise<void> => {
    await api("POST", `/sessions/${segment(this.id)}/stop`)
  }

  /** "" when the question is dealt with; else why it is still open. */
  answer = async (body: Answer): Promise<string> => {
    let line = ""
    try {
      await api("POST", `/sessions/${segment(this.id)}/answer`, { body })
    } catch (error) {
      if (!(error instanceof ApiError && ["already_answered", "not_found"].includes(error.code))) {
        this.onError(error)
        return sentence(error)
      }
      line = "That question was answered elsewhere; your answer wasn't used."
    }
    const { feed } = this.view
    const items = line ? [...feed.items, { kind: "note" as const, tone: "plain" as const, text: line, key: (feed.items.at(-1)?.key ?? 0) + 1 }] : feed.items
    this.set({ feed: { ...feed, items, open: feed.open.filter((question) => question.id !== body.question_id) } })
    return ""
  }
}
