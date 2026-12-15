import { ArrowUp, CornerDownLeft, Square, X } from "lucide-react"
import { IconButton } from "@/components/icon-button"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { ErrorNote } from "@/components/notes"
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
    <form noValidate className="grid gap-2" onSubmit={(e) => {
      e.preventDefault()
      store.submit()
    }}>
      {queue.length > 0 && (
        <ul aria-label="Messages waiting for this turn to end" className="grid gap-1">
          {queue.map((queued) => (
            <li key={queued.id} className="flex items-center gap-2 rounded-lg bg-muted py-0.5 pr-0.5 pl-3 text-sm">
              <CornerDownLeft aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
              <span className="sr-only">Queued: </span>
              <span className="min-w-0 flex-1 truncate">{queued.text}</span>
              <IconButton label={`Remove queued message: ${queued.text.slice(0, 60)}`} onClick={() => store.unqueue(queued.id)}>
                <X aria-hidden className="size-4" />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
      <ErrorNote>{problem}</ErrorNote>
      <div className="rounded-2xl border bg-card shadow-sm shadow-black/5 focus-within:border-muted-foreground/60">
        <Textarea id="message" aria-label="Message" aria-describedby="message-help" value={draft} disabled={connection === "signed_out"}
          rows={Math.min(8, Math.max(1, draft.split("\n").length))}
          className="rounded-none border-0 bg-transparent! shadow-none focus-visible:ring-0 block field-sizing-content max-h-[40dvh] min-h-12 w-full resize-none bg-transparent px-4 pt-3 pb-1 text-base leading-relaxed disabled:opacity-60 md:text-[0.9375rem]"
          placeholder={ended ? "Send a message to start this session again" : "Ask for a change or the next step"}
          onChange={(e) => store.setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (!sends(e)) return
            e.preventDefault()
            store.submit()
          }} />
        <div className="flex items-center gap-1.5 p-2 pl-4">
          <p id="message-help" className="min-w-0 flex-1 text-xs text-muted-foreground">{help}</p>
          {running && waitsInTurn(feed) && (
            <Button variant="ghost" size="sm" onClick={() => void store.toBackground()}>Move to background</Button>
          )}
          {running && (
            <IconButton variant="outline" className="rounded-full" label={feed.cancelling ? "Cancelling…" : "Cancel turn"}
              disabled={feed.cancelling} onClick={() => void store.cancel()}>
              <Square aria-hidden className="size-3 fill-current" />
            </IconButton>
          )}
          <IconButton type="submit" className="rounded-full" disabled={!draft.trim() || connection === "signed_out"}
            label={busy ? "Queue message" : "Send"}>
            <ArrowUp aria-hidden className="size-4.5" />
          </IconButton>
        </div>
      </div>
    </form>
  )
}
