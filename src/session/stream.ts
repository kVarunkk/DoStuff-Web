// `WS /sessions/{id}/stream`, reconnecting from the last message received. No page and no React in it.
import type { StreamMessage } from "@/lib/types"

const TOO_SLOW = 4008
const SIGNED_OUT = 4001 // or the session was deleted
const FIRST_MS = 1000
const MAX_MS = 30_000
const STABLE_MS = 5000 // a connection that lasted this long was working

export type Verdict = "retry" | "signed_out" | "gone"
export type StreamEvents = {
  /** The last `n` received: where a new connection goes on. */
  after: () => number
  message: (message: StreamMessage) => void
  state: (state: "live" | "reconnecting") => void
  /** A refused connection doesn't say why (a page sees only close 1006), so the API is asked. */
  diagnose: () => Promise<Verdict>
  ended: (why: Exclude<Verdict, "retry">) => void
}

export function streamUrl(sessionId: string, after: number): string {
  const site = window.location
  return `${site.protocol === "https:" ? "wss" : "ws"}://${site.host}/api/sessions/${encodeURIComponent(sessionId)}/stream?after=${after}`
}

/** Starts watching; returns how to stop. */
export function watch(sessionId: string, events: StreamEvents): () => void {
  let socket: WebSocket | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  let delay = FIRST_MS
  let over = false

  const later = () => {
    timer = setTimeout(connect, delay)
    delay = Math.min(delay * 2, MAX_MS)
  }

  function connect(): void {
    let openedAt = 0
    const mine = new WebSocket(streamUrl(sessionId, events.after()))
    socket = mine
    mine.onopen = () => {
      openedAt = Date.now()
      if (!over) events.state("live")
    }
    mine.onmessage = (frame) => {
      if (over) return
      let message: unknown
      try {
        message = JSON.parse(String(frame.data))
      } catch {
        return
      }
      if (typeof message !== "object" || message === null) return
      delay = FIRST_MS
      events.message(message as StreamMessage)
    }
    mine.onclose = async ({ code }) => {
      if (over) return
      socket = null
      events.state("reconnecting")
      if (code === TOO_SLOW) {
        connect()
        return
      }
      if (openedAt && Date.now() - openedAt >= STABLE_MS) delay = FIRST_MS
      if (!openedAt || code === SIGNED_OUT) {
        const verdict = await events.diagnose()
        if (over) return
        if (verdict !== "retry") {
          over = true
          window.removeEventListener("online", now)
          events.ended(verdict)
          return
        }
      }
      later()
    }
  }

  function now(): void { // the network is back: don't sit out the wait
    if (socket !== null || timer === undefined) return
    clearTimeout(timer)
    timer = undefined
    delay = FIRST_MS
    connect()
  }

  window.addEventListener("online", now)
  connect()
  return () => {
    over = true
    clearTimeout(timer)
    window.removeEventListener("online", now)
    socket?.close()
  }
}
