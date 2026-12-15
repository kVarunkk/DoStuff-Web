import { ArrowUp, CornerDownLeft, Square, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ErrorNote } from "@/components/ui/notes"
import { sends } from "@/lib/keys"
import { ENDED, isBusy, STARTING, waitsInTurn } from "./feed"
import type { SessionStore, SessionView } from "./store"

export function Composer({ store, view }: { store: SessionStore; view: SessionView }) {
  const { feed, draft, queue, sending, problem, connection } = view
  const busy = isBusy(feed)
  const running = busy && !STARTING.includes(feed.status)
  const ended = ENDED.includes(feed.status)
  const help = sending ? "Sending…"
    : busy ? "Your message goes when this turn ends."
      : ended ? "A message starts a new sandbox on the saved branch." : ""
  return (
    <form className="grid gap-2" onSubmit={(e) => {
      e.preventDefault()
      store.submit()
    }}>
      {queue.length > 0 && (
        <ul aria-label="Messages waiting for this turn to end" className="grid gap-1">
          {queue.map((queued) => (
            <li key={queued.id} className="flex items-center gap-2 rounded-lg bg-surface py-0.5 pr-0.5 pl-3 text-sm">
              <CornerDownLeft aria-hidden className="size-3.5 shrink-0 text-muted" />
              <span className="sr-only">Queued: </span>
              <span className="min-w-0 flex-1 truncate">{queued.text}</span>
              <Button look="quiet" size="icon" aria-label={`Remove queued message: ${queued.text.slice(0, 60)}`} onClick={() => store.unqueue(queued.id)}>
                <X aria-hidden className="size-4" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <ErrorNote>{problem}</ErrorNote>
      <div className="rounded-2xl border bg-raised shadow-sm shadow-black/5 focus-within:border-muted/60">
        <textarea id="message" aria-label="Message" aria-describedby="message-help" value={draft} disabled={connection === "signed_out"}
          rows={Math.min(8, Math.max(1, draft.split("\n").length))}
          className="block field-sizing-content max-h-[40dvh] min-h-12 w-full resize-none bg-transparent px-4 pt-3 pb-1 text-base leading-relaxed outline-none placeholder:text-muted disabled:opacity-60 sm:text-[0.9375rem]"
          placeholder={ended ? "Send a message to start this session again" : "Ask for a change or the next step"}
          onChange={(e) => store.setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (!sends(e)) return
            e.preventDefault()
            store.submit()
          }} />
        <div className="flex items-center gap-1.5 p-2 pl-4">
          <p id="message-help" className="min-w-0 flex-1 text-xs text-muted">{help}</p>
          {running && waitsInTurn(feed) && (
            <Button look="quiet" size="small" onClick={() => void store.toBackground()}>Move to background</Button>
          )}
          {running && (
            <Button size="icon" className="rounded-full" aria-label={feed.cancelling ? "Cancelling…" : "Cancel turn"} title="Cancel turn"
              disabled={feed.cancelling} onClick={() => void store.cancel()}>
              <Square aria-hidden className="size-3 fill-current" />
            </Button>
          )}
          <Button type="submit" look="primary" size="icon" className="rounded-full" disabled={!draft.trim() || connection === "signed_out"}
            aria-label={busy ? "Queue message" : "Send"} title={busy ? "Queue message" : "Send"}>
            <ArrowUp aria-hidden className="size-4.5" />
          </Button>
        </div>
      </div>
    </form>
  )
}
