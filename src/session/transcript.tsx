import { ArrowDown, ChevronRight } from "lucide-react"
import { memo, useEffect, useLayoutEffect, useRef, useState } from "react"
import { Diff } from "@/components/diff"
import { LongText } from "@/components/long-text"
import { Markdown } from "@/components/markdown"
import { Outside } from "@/components/page"
import { Button } from "@/components/ui/button"
import { Loading } from "@/components/ui/notes"
import { cn } from "@/lib/cn"
import { cost, duration, oneLine, safeHref } from "@/lib/text"
import { isBusy, STARTING, type Feed, type Item } from "./feed"

const SHOWN = 200 // steps on the page; older ones come on request, so thousands stay fast (REQ-23)
const NEAR_END_PX = 60

/** The conversation, from the newest step back. It follows the end only while the reader is there. */
export function Transcript({ feed, ready }: { feed: Feed; ready: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  const [pinned, setPinned] = useState<number | null>(null) // the first step shown, while the reader is further up
  const heightBefore = useRef<number | null>(null)
  const tail = Math.max(0, Math.floor((feed.items.length - SHOWN) / 50) * 50) // in steps of 50, so it rarely moves
  const first = Math.min(pinned ?? tail, tail)
  const atEnd = pinned === null

  useLayoutEffect(() => {
    const element = box.current
    if (!element) return
    if (heightBefore.current !== null) { // older steps came in above: stay where the reader was
      element.scrollTop += element.scrollHeight - heightBefore.current
      heightBefore.current = null
    } else if (atEnd) {
      element.scrollTop = element.scrollHeight
    }
  }, [feed.items, feed.streaming, first, atEnd, ready])

  return (
    <div className="relative min-h-0 flex-1">
      <div ref={box} role="log" aria-label="Transcript" aria-live="off" tabIndex={0}
        className="relative h-full overflow-y-auto px-4 [overflow-anchor:none]"
        onScroll={(e) => {
          const { scrollHeight, scrollTop, clientHeight } = e.currentTarget
          const near = scrollHeight - scrollTop - clientHeight < NEAR_END_PX
          if (near !== atEnd) setPinned(near ? null : first)
        }}>
        <div className="mx-auto max-w-3xl py-6">
          {!ready && <Loading>Loading the conversation…</Loading>}
          {ready && first > 0 && (
            <Button size="small" className="mb-4" onClick={() => {
              heightBefore.current = box.current?.scrollHeight ?? null
              setPinned(Math.max(0, first - SHOWN))
            }}>
              Show earlier ({first} more)
            </Button>
          )}
          {ready && <ol>{feed.items.slice(first).map((item) => <Step key={item.key} item={item} />)}</ol>}
          {ready && feed.streaming && <div className="mt-4"><Markdown text={feed.streaming} /></div>}
          {ready && isBusy(feed) && <Working feed={feed} />}
        </div>
      </div>
      {!atEnd && (
        <Button size="small" onClick={() => setPinned(null)} className="absolute bottom-3 left-1/2 -translate-x-1/2">
          <ArrowDown aria-hidden className="size-4" />Go to the latest
        </Button>
      )}
    </div>
  )
}

function Working({ feed }: { feed: Feed }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  const word = feed.cancelling ? "Cancelling…"
    : STARTING.includes(feed.status) ? "Sandbox starting…"
      : feed.open.length ? "Waiting for your answer" : "Working…"
  return (
    <p className="mt-4 flex items-center gap-2 text-sm text-muted">
      <span aria-hidden className="working-mark size-2.5 rounded-full bg-primary" />
      <span role="status">{word}</span>
      {feed.turnStartedAt !== null && <span aria-hidden>{duration((now - feed.turnStartedAt) / 1000)}</span>}
    </p>
  )
}

const NOTE = { plain: "text-muted", warn: "text-warn", bad: "text-bad" }
const OUTCOME = { worked: "Worked", cancelled: "Cancelled", failed: "Turn failed" }

const Step = memo(function Step({ item }: { item: Item }) {
  switch (item.kind) {
    case "prompt":
      return (
        <li className="mt-8 border-l-4 border-primary bg-surface py-2.5 pr-3 pl-4 first:mt-0">
          <span className="sr-only">You asked: </span>
          <LongText text={item.text} className="[&_pre]:font-sans [&_pre]:text-base" />
        </li>
      )
    case "reply":
      return (
        <li className="mt-4">
          <Markdown text={item.text} />
          {item.interrupted && <p className="mt-1 text-sm text-muted">This reply was interrupted.</p>}
        </li>
      )
    case "tool":
      return <ToolStep item={item} />
    case "diff":
      return <li className="my-1.5 ml-5"><Diff text={item.text} label="Change made" /></li>
    case "note":
      return (
        <li className={cn("mt-2", NOTE[item.tone])}>
          <LongText text={item.tone === "bad" ? `Error: ${item.text}` : item.text} className="[&_pre]:font-sans [&_pre]:text-sm" />
        </li>
      )
    case "pr": {
      const href = safeHref(item.url)
      const name = `Pull request #${item.number}`
      return (
        <li className="mt-3 rounded-md bg-good-wash px-3 py-2">
          {href ? <Outside href={href} className="font-semibold underline underline-offset-2">{name}</Outside> : name} is open.
        </li>
      )
    }
    case "done":
      return (
        <li className="mt-3 text-sm text-muted">
          {OUTCOME[item.outcome]}
          {item.seconds !== null && `${item.outcome === "worked" ? " for" : " after"} ${duration(item.seconds)}`}
          {item.usd !== null && `, ${cost(item.usd)}`}
        </li>
      )
  }
})

function ToolStep({ item }: { item: Extract<Item, { kind: "tool" }> }) {
  const opensItself = item.name === "ask_user" && item.result !== null // the answers are the whole point
  const rest = item.label.startsWith(item.name) ? item.label.slice(item.name.length) : item.label
  const argument = oneLine(rest.slice(0, 2000).replace(/^\(/, "").replace(/\)$/, ""))
  return (
    <li className="mt-1.5 border-l pl-3">
      <details className="group" open={opensItself || undefined}>
        <summary className="flex list-none items-center gap-2 rounded-sm py-0.5 font-mono text-[0.8125rem] [&::-webkit-details-marker]:hidden">
          <ChevronRight aria-hidden className="size-3.5 shrink-0 text-muted group-open:rotate-90" />
          {item.agent && <span className="shrink-0 text-muted">{oneLine(item.agent)}</span>}
          <span className="shrink-0 font-semibold">{oneLine(item.name)}</span>
          <span className="truncate text-muted">{argument.slice(0, 300)}</span>
          {item.result === null && <span className="sr-only">(no result yet)</span>}
        </summary>
        <div className="my-1.5 ml-5 grid gap-2 bg-surface p-3">
          {argument.length > 60 && <LongText text={item.label} className="border-b pb-2" />}
          {item.result === null ? <p className="text-sm text-muted">No result yet.</p> : <LongText text={item.result || "(no output)"} />}
        </div>
      </details>
    </li>
  )
}
