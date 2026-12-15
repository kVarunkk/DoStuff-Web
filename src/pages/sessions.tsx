import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query"
import { Trash2 } from "lucide-react"
import { useState } from "react"
import { Link, useSearchParams } from "react-router"
import { Outside, Page } from "@/components/page"
import { Status, statusWord } from "@/components/status"
import { Button, buttonLook } from "@/components/ui/button"
import { Confirm } from "@/components/ui/confirm"
import { Select } from "@/components/ui/field"
import { ErrorNote } from "@/components/ui/notes"
import { RowsWaiting } from "@/components/ui/skeleton"
import { api, segment, sentence } from "@/lib/api"
import { sessions } from "@/lib/queries"
import { age, cost, oneLine, safeHref } from "@/lib/text"
import { SESSION_STATUSES, type Session, type SessionStatus } from "@/lib/types"

export function SessionsPage() {
  const [query, setQuery] = useSearchParams()
  const status = SESSION_STATUSES.find((one) => one === query.get("status")) ?? ""
  const list = useInfiniteQuery(sessions(status))
  const client = useQueryClient()
  const [deleting, setDeleting] = useState<Session | null>(null)
  const rows = list.data?.pages.flat() ?? []
  return (
    <Page title="Sessions" actions={
      <label className="flex items-center gap-2 text-sm text-muted">
        Show
        <Select value={status} className="w-auto" onChange={(e) => setQuery(e.target.value ? { status: e.target.value } : {}, { replace: true })}>
          <option value="">all</option>
          {SESSION_STATUSES.map((one: SessionStatus) => <option key={one} value={one}>{statusWord(one).toLowerCase()}</option>)}
        </Select>
      </label>
    }>
      {list.error && <ErrorNote>{sentence(list.error)}</ErrorNote>}
      {list.isPending && <RowsWaiting rows={5} lines={["base", "small"]} row="py-3.5" />}
      {list.data && rows.length === 0 && (status
        ? <p>No session is {statusWord(status).toLowerCase()}.</p>
        : (
          <div>
            <p className="max-w-[60ch]">No sessions yet. Pick a repository, say what you want done, and watch it happen.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link to="/sessions/new" className={buttonLook({ look: "primary" })}>Start a session</Link>
              <Link to="/setup" className={buttonLook()}>Check your setup</Link>
            </div>
          </div>
        ))}
      {rows.length > 0 && (
        <ul className="divide-y overflow-hidden rounded-xl border bg-raised [&>li]:px-4">
          {rows.map((row) => <Row key={row.id} row={row} onDelete={() => setDeleting(row)} />)}
        </ul>
      )}
      {list.hasNextPage && (
        <div><Button busy={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>Show more</Button></div>
      )}
      {deleting && (
        <Confirm title="Delete this session?" action="Delete session" onClose={() => setDeleting(null)}
          onConfirm={async () => {
            await api("DELETE", `/sessions/${segment(deleting.id)}`)
            await client.invalidateQueries({ queryKey: ["sessions"] })
          }}>
          <p>“{oneLine(deleting.title) || deleting.repo}” and its transcript will be gone. What was pushed to {deleting.branch} stays on GitHub.</p>
          {!["stopped", "failed"].includes(deleting.status) && <p className="mt-2">It is still running: stop it first.</p>}
        </Confirm>
      )}
    </Page>
  )
}

function Row({ row, onDelete }: { row: Session; onDelete: () => void }) {
  const title = oneLine(row.title) || "Untitled session"
  const pr = safeHref(row.pr_url)
  return (
    <li className="group grid grid-cols-[1fr_auto] items-center gap-x-3 py-3 hover:bg-surface/50">
      <div className="min-w-0">
        <Link to={`/sessions/${row.id}`} className="block truncate font-medium hover:underline">{title}</Link>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[0.8125rem] text-muted">
          <span className="text-foreground"><Status status={row.status} /></span>
          <span className="[overflow-wrap:anywhere]">{row.repo}</span>
          <span className="hidden font-mono text-xs sm:inline">{row.branch}</span>
          {pr && <Outside href={pr}>Pull request</Outside>}
          {row.spent_usd > 0 && <span>{cost(row.spent_usd)}</span>}
          <time dateTime={row.created_at}>{age(row.created_at)}</time>
        </div>
      </div>
      <Button look="quiet" size="icon" aria-label={`Delete ${title}`} onClick={onDelete}><Trash2 aria-hidden className="size-4" /></Button>
    </li>
  )
}
