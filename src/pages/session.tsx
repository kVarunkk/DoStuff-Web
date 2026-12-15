import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect, useState, useSyncExternalStore } from "react"
import { useParams, useSearchParams } from "react-router"
import { Outside, usePageTitle } from "@/components/page"
import { Status } from "@/components/status"
import { Button } from "@/components/ui/button"
import { Confirm } from "@/components/ui/confirm"
import { ErrorNote, Loading } from "@/components/ui/notes"
import { ApiError, sentence, signInUrl } from "@/lib/api"
import { useAuthProblem } from "@/lib/auth"
import { session as sessionQuery, workspace as workspaceQuery } from "@/lib/queries"
import { cost, count, oneLine, plural, safeHref } from "@/lib/text"
import type { Answer, SessionDetail } from "@/lib/types"
import { ChangedFiles } from "@/session/changed-files"
import { Composer } from "@/session/composer"
import { caughtUp, ENDED, STARTING } from "@/session/feed"
import { PullRequestForm } from "@/session/pull-request"
import { QuestionCard } from "@/session/question-card"
import { SessionStore } from "@/session/store"
import { Transcript } from "@/session/transcript"
import { NotFound } from "./not-found"

export function SessionPage() {
  const { id = "" } = useParams()
  // Never from the cache: where the past ends (`last_event_n`) must be what it is now
  const detail = useQuery({ ...sessionQuery(id), gcTime: 0, staleTime: Infinity, refetchOnWindowFocus: false })
  if (detail.data) return <LiveSession key={id} session={detail.data} />
  if (detail.error instanceof ApiError && [404, 422].includes(detail.error.status)) {
    return <NotFound what="There is no such session, or it isn't yours." />
  }
  return <div className="mx-auto max-w-4xl px-4">{detail.error ? <ErrorNote className="mt-8">{sentence(detail.error)}</ErrorNote> : <Loading />}</div>
}

function LiveSession({ session }: { session: SessionDetail }) {
  const report = useAuthProblem()
  const client = useQueryClient()
  const [store] = useState(() => new SessionStore(session, report))
  const view = useSyncExternalStore(store.subscribe, store.snapshot)
  useEffect(() => store.start(), [store])
  const { feed, connection } = view
  const ready = caughtUp(feed)
  const title = oneLine(session.title) || "Untitled session"
  usePageTitle(title)

  // What isn't in the stream (the cost as the server counts it, the files) is read again when a turn ends
  const ends = `${feed.turnsDone} ${feed.status}`
  useEffect(() => {
    if (!ready) return
    void client.invalidateQueries({ queryKey: ["session", session.id] })
    void client.invalidateQueries({ queryKey: ["workspace", session.id] })
  }, [client, session.id, ready, ends])
  const files = useQuery({ ...workspaceQuery(session.id), enabled: ready, gcTime: 0, staleTime: Infinity, refetchOnWindowFocus: false })

  const [query, setQuery] = useSearchParams()
  const showFiles = query.get("view") === "files"
  const [asking, setAsking] = useState<"stop" | "pr" | null>(null)
  const prItem = feed.items.findLast((item) => item.kind === "pr")
  const pr = safeHref(prItem?.kind === "pr" ? prItem.url : session.pr_url)
  const canOpenPr = !pr && files.data?.pushed === true && files.data.ahead > 0
  const tokens = feed.tokensIn + feed.tokensOut
  const usd = Math.max(feed.usd, session.spent_usd)

  // The card that had the keyboard's focus goes away with its answer: the message box is next
  async function answer(body: Answer) {
    const problem = await store.answer(body)
    if (!problem) document.getElementById("message")?.focus()
    return problem
  }

  if (connection === "gone") return <NotFound what="This session was deleted." />
  return (
    <div className="flex h-full flex-col">
      <div className="border-b px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h1 className="min-w-0 flex-1 basis-60 truncate text-lg font-semibold">{title}</h1>
          <div className="flex flex-wrap gap-2">
            {pr && (
              <Outside href={pr} className="self-center text-sm font-semibold text-primary underline underline-offset-2">
                Pull request{prItem?.kind === "pr" ? ` #${prItem.number}` : ""}
              </Outside>
            )}
            {canOpenPr && (
              <Button size="small" look="primary" aria-expanded={asking === "pr"} onClick={() => setAsking(asking === "pr" ? null : "pr")}>
                Open pull request
              </Button>
            )}
            <Button size="small" aria-pressed={showFiles} onClick={() => setQuery(showFiles ? {} : { view: "files" }, { replace: true })}>
              {files.data?.files.length ? plural(files.data.files.length, "changed file") : "Changed files"}
            </Button>
            {!ENDED.includes(feed.status) && <Button size="small" look="danger" onClick={() => setAsking("stop")}>Stop session</Button>}
          </div>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
          <span className="text-foreground">
            {STARTING.includes(feed.status) ? "Sandbox starting…" : <Status status={feed.status} />}
          </span>
          {connection === "reconnecting" && <span role="status" className="font-semibold text-warn">Reconnecting…</span>}
          <span className="[overflow-wrap:anywhere]">{session.repo}</span>
          <span className="font-mono text-[0.8125rem] [overflow-wrap:anywhere]">{session.branch}</span>
          <span>{session.model}</span>
          {tokens > 0 && <span>{count(tokens)} tokens</span>}
          {usd > 0 && <span>{cost(usd)}</span>}
        </div>
        {feed.status === "failed" && <ErrorNote className="mt-2">{feed.error || "The session failed."}</ErrorNote>}
        {asking === "pr" && canOpenPr && <PullRequestForm session={session} onClose={() => setAsking(null)} />}
      </div>

      <div className="flex min-h-0 flex-1">
        <section aria-label="Conversation" className={showFiles ? "hidden min-w-0 flex-1 flex-col lg:flex" : "flex min-w-0 flex-1 flex-col"}>
          <Transcript feed={feed} ready={ready} />
          <div className="relative max-h-[70%] shrink-0 overflow-y-auto border-t px-4 py-3">
            <div className="mx-auto grid max-w-3xl gap-3">
              {connection === "signed_out"
                ? <p>You're signed out. <a className="text-primary underline" href={signInUrl(`/sessions/${session.id}`)}>Sign in again</a> to go on watching.</p>
                : ready && feed.open.map((question) => <QuestionCard key={question.id} question={question} onAnswer={answer} />)}
              <Composer store={store} view={view} />
            </div>
          </div>
        </section>
        {showFiles && <ChangedFiles id={session.id} files={files} />}
      </div>

      {asking === "stop" && (
        <Confirm title="Stop this session?" action="Stop session" onClose={() => setAsking(null)} onConfirm={store.stop}>
          The running turn ends and the sandbox is removed. Unpushed work is saved to {session.branch} first. A new message
          starts the session again.
        </Confirm>
      )}
    </div>
  )
}
