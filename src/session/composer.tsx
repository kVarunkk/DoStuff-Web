import { X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/field"
import { ErrorNote } from "@/components/ui/notes"
import { ENDED, isBusy, STARTING } from "./feed"
import type { SessionStore, SessionView } from "./store"

export function Composer({ store, view }: { store: SessionStore; view: SessionView }) {
  const { feed, draft, queue, sending, problem, connection } = view
  const busy = isBusy(feed)
  const ended = ENDED.includes(feed.status)
  const help = sending ? "Sending…"
    : busy ? "Your message goes when this turn ends."
      : ended ? "A message starts a new sandbox on the saved branch." : "Ctrl+Enter sends."
  return (
    <form className="grid gap-2" onSubmit={(e) => {
      e.preventDefault()
      store.submit()
    }}>
      {queue.length > 0 && (
        <ul aria-label="Messages waiting for this turn to end" className="grid gap-1">
          {queue.map((queued) => (
            <li key={queued.id} className="flex items-center gap-2 text-sm">
              <span className="shrink-0 text-muted">Queued</span>
              <span className="truncate">{queued.text}</span>
              <Button look="quiet" size="small" aria-label={`Remove queued message: ${queued.text.slice(0, 60)}`} onClick={() => store.unqueue(queued.id)}>
                <X aria-hidden className="size-4" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <ErrorNote>{problem}</ErrorNote>
      <Textarea id="message" aria-label="Message" aria-describedby="message-help" rows={draft.split("\n").length > 3 ? 6 : 2} value={draft}
        disabled={connection === "signed_out"}
        placeholder={ended ? "Send a message to start this session again" : "Ask for a change or the next step"}
        onChange={(e) => store.setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
            e.preventDefault()
            store.submit()
          }
        }} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p id="message-help" className="text-sm text-muted">{help}</p>
        <div className="ml-auto flex gap-2">
          {busy && !STARTING.includes(feed.status) && (
            <Button disabled={feed.cancelling} onClick={() => void store.cancel()}>{feed.cancelling ? "Cancelling…" : "Cancel turn"}</Button>
          )}
          <Button type="submit" look="primary" disabled={!draft.trim() || connection === "signed_out"}>{busy ? "Queue message" : "Send"}</Button>
        </div>
      </div>
    </form>
  )
}
