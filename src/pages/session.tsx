import { useQuery, useQueryClient } from "@tanstack/react-query"
import { FileDiff, GitPullRequest, Power } from "lucide-react"
import { useEffect, useState, useSyncExternalStore } from "react"
import { useParams, useSearchParams } from "react-router"
import { IconButton } from "@/components/icon-button"
import { Outside, usePageTitle } from "@/components/page"
import { MenuButton } from "@/components/shell"
import { Status } from "@/components/status"
import { Button, buttonVariants } from "@/components/ui/button"
import { Toggle } from "@/components/ui/toggle"
import { Confirm } from "@/components/confirm"
import { ErrorNote } from "@/components/notes"
import { ApiError, sentence, signInUrl } from "@/lib/api"
import { useAuthProblem } from "@/lib/auth"
import { session as sessionQuery, workspace as workspaceQuery } from "@/lib/queries"
import { cost, count, oneLine, safeHref } from "@/lib/text"
import type { Answer, SessionDetail } from "@/lib/types"
import { ChangedFiles } from "@/session/changed-files"
import { Composer } from "@/session/composer"
import { caughtUp, ENDED, STARTING } from "@/session/feed"
import { PullRequestForm } from "@/session/pull-request"
import { QuestionCard } from "@/session/question-card"
import { SessionWaiting } from "@/session/skeleton"
import { SessionStore } from "@/session/store"
import { Tasks } from "@/session/tasks"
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
  if (!detail.error) return <SessionWaiting />
  return <div className="px-2 py-2"><MenuButton /><ErrorNote className="mx-auto mt-8 max-w-3xl">{sentence(detail.error)}</ErrorNote></div>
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
  useEffect(() => {
    void client.invalidateQueries({ queryKey: ["sessions"] }) // the sidebar shows the same status
  }, [client, feed.status])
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
  const changed = files.data?.files.length ?? 0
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
      <header className="shrink-0 border-b px-2 py-2 lg:px-4">
        <div className="flex items-center gap-1.5">
          <MenuButton />
          <div className="min-w-0 flex-1 max-lg:pl-1">
            <h1 className="truncate text-[0.9375rem] font-semibold">{title}</h1>
            <div className="flex items-center gap-x-3 overflow-hidden text-xs whitespace-nowrap text-muted-foreground">
              <span className="text-foreground">
                {STARTING.includes(feed.status) ? "Sandbox starting…" : <Status status={feed.status} />}
              </span>
              {connection === "reconnecting" && <span role="status" className="font-medium text-warn">Reconnecting…</span>}
              <span className="min-w-0 truncate">{session.repo}</span>
              <span className="hidden min-w-0 truncate font-mono md:inline">{session.branch}</span>
              <span className="hidden min-w-0 truncate xl:inline">{session.model}</span>
              {tokens > 0 && <span className="hidden sm:inline">{count(tokens)} tokens</span>}
              {usd > 0 && <span className="max-sm:hidden">{cost(usd)}</span>}
            </div>
          </div>
          {pr && (
            <Outside href={pr} className={buttonVariants({ variant: "outline", size: "sm" })}>
              <GitPullRequest aria-hidden className="size-4 text-good" /><span className="max-sm:sr-only">Pull request</span>{prItem?.kind === "pr" ? ` #${prItem.number}` : ""}
            </Outside>
          )}
          {canOpenPr && (
            <Button size="sm" aria-label="Open pull request" aria-expanded={asking === "pr"} onClick={() => setAsking(asking === "pr" ? null : "pr")}>
              <GitPullRequest aria-hidden className="size-4" /><span className="max-sm:hidden">Open pull request</span>
            </Button>
          )}
          {changed > 0 && (
            <Toggle variant="outline" size="sm" pressed={showFiles} onPressedChange={(on) => setQuery(on ? { view: "files" } : {}, { replace: true })}>
              <FileDiff aria-hidden className="size-4" /><span className="max-sm:sr-only">Changes</span><span className="text-muted-foreground tabular-nums">{changed}</span>
            </Toggle>
          )}
          {ENDED.includes(feed.status) ? <span aria-hidden className="size-8 pointer-coarse:size-10" /> : (
            <IconButton label="Stop session" onClick={() => setAsking("stop")}><Power aria-hidden className="size-4" /></IconButton>
          )}
        </div>
        {feed.status === "failed" && <ErrorNote className="mt-2">{feed.error || "The session failed."}</ErrorNote>}
        {asking === "pr" && canOpenPr && <PullRequestForm session={session} onClose={() => setAsking(null)} />}
      </header>

      <div className="flex min-h-0 flex-1">
        <section aria-label="Conversation" className={showFiles ? "hidden min-w-0 flex-1 flex-col lg:flex" : "flex min-w-0 flex-1 flex-col"}>
          <Transcript feed={feed} ready={ready} />
          <div className="relative max-h-[75%] shrink-0 overflow-y-auto [scrollbar-gutter:stable] px-3 pt-1 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-4">
            <div className="mx-auto grid max-w-3xl gap-3">
              {connection === "signed_out"
                ? <p>You're signed out. <a className="text-signal underline" href={signInUrl(`/sessions/${session.id}`)}>Sign in again</a> to go on watching.</p>
                : ready && feed.open.map((question) => <QuestionCard key={question.id} question={question} onAnswer={answer} />)}
              {ready && feed.tasks.length > 0 && <Tasks tasks={feed.tasks} onStop={(task) => void store.stopTask(task)} />}
              <Composer store={store} view={view} />
            </div>
          </div>
        </section>
        {showFiles && <ChangedFiles id={session.id} files={files} onClose={() => setQuery({}, { replace: true })} />}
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
