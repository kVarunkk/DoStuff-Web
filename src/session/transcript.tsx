import {
  ArrowDown, Bot, ChevronRight, CircleHelp, FileText, GitPullRequest, Globe, ListTodo, Pencil, Search, SquareTerminal, Wrench, type LucideIcon,
} from "lucide-react"
import { memo, useLayoutEffect, useRef, useState } from "react"
import { Diff } from "@/components/diff"
import { LongText } from "@/components/long-text"
import { Markdown } from "@/components/markdown"
import { Outside } from "@/components/page"
import { Button } from "@/components/ui/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { cn } from "@/lib/cn"
import { cost, duration, oneLine, safeHref } from "@/lib/text"
import { isBusy, STARTING, type Feed, type Item } from "./feed"
import { TranscriptWaiting } from "./skeleton"
import { useNow } from "./tasks"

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
        className="relative h-full overflow-y-auto px-4 [overflow-anchor:none] [scrollbar-gutter:stable]"
        onScroll={(e) => {
          const { scrollHeight, scrollTop, clientHeight } = e.currentTarget
          const near = scrollHeight - scrollTop - clientHeight < NEAR_END_PX
          if (near !== atEnd) setPinned(near ? null : first)
        }}>
        <div className="mx-auto max-w-3xl py-6">
          {!ready && <TranscriptWaiting />}
          {ready && first > 0 && (
            <Button variant="outline" size="sm" className="mb-4" onClick={() => {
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
        <Button variant="outline" size="sm" onClick={() => setPinned(null)} className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full shadow-md shadow-black/10">
          <ArrowDown aria-hidden className="size-4" />Go to the latest
        </Button>
      )}
    </div>
  )
}

function Working({ feed }: { feed: Feed }) {
  const now = useNow()
  const word = feed.cancelling ? "Cancelling…"
    : STARTING.includes(feed.status) ? "Sandbox starting…"
      : feed.open.length ? "Waiting for your answer" : "Working…"
  return (
    <p className="mt-5 flex items-center gap-2.5 text-sm text-muted-foreground">
      <span aria-hidden className="working-mark size-2 rounded-full bg-signal" />
      <span role="status">{word}</span>
      {feed.turnStartedAt !== null && <span aria-hidden className="tabular-nums">{duration((now - feed.turnStartedAt) / 1000)}</span>}
    </p>
  )
}

const NOTE = { plain: "text-muted-foreground", warn: "text-warn", bad: "text-destructive" }
const OUTCOME = { worked: "Worked", cancelled: "Cancelled", failed: "Turn failed" }

const Step = memo(function Step({ item }: { item: Item }) {
  switch (item.kind) {
    case "prompt":
      return (
        <li className="mt-9 ml-auto w-fit max-w-[88%] rounded-2xl rounded-br-md bg-muted px-4 py-2.5 first:mt-0">
          <span className="sr-only">You asked: </span>
          <LongText text={item.text} className="[&_pre]:font-sans [&_pre]:text-[0.9375rem]" />
        </li>
      )
    case "reply":
      return (
        <li className="mt-5">
          <Markdown text={item.text} />
          {item.interrupted && <p className="mt-1 text-sm text-muted-foreground">This reply was interrupted.</p>}
        </li>
      )
    case "tool":
      return <ToolStep item={item} />
    case "diff":
      return <li className="mt-2 mb-3 sm:ml-6.5"><Diff text={item.text} label="Change made" /></li>
    case "note":
      return (
        <li className={cn("mt-2.5", NOTE[item.tone])}>
          <LongText text={item.tone === "bad" ? `Error: ${item.text}` : item.text} className="[&_pre]:font-sans [&_pre]:text-sm" />
        </li>
      )
    case "pr": {
      const href = safeHref(item.url)
      const name = `Pull request #${item.number}`
      return (
        <li className="mt-4 flex items-center gap-2.5 rounded-xl border bg-card px-4 py-3 text-sm">
          <GitPullRequest aria-hidden className="size-4 shrink-0 text-good" />
          <span>{href ? <Outside href={href} className="font-medium underline underline-offset-2">{name}</Outside> : name} is open.</span>
        </li>
      )
    }
    case "done":
      return (
        <li className="mt-4 text-xs text-muted-foreground">
          {OUTCOME[item.outcome]}
          {item.seconds !== null && `${item.outcome === "worked" ? " for" : " after"} ${duration(item.seconds)}`}
          {item.usd !== null && `, ${cost(item.usd)}`}
        </li>
      )
  }
})

const ICONS: [RegExp, LucideIcon][] = [
  [/shell|bash|command|terminal/, SquareTerminal], [/edit|write|patch/, Pencil], [/web|fetch/, Globe], [/grep|glob|search|find/, Search],
  [/read|file/, FileText], [/agent|message/, Bot], [/todo/, ListTodo], [/ask/, CircleHelp], [/pull|_pr/, GitPullRequest],
]

function ToolStep({ item }: { item: Extract<Item, { kind: "tool" }> }) {
  const [open, setOpen] = useState<boolean | null>(null) // until the reader chooses
  const opensItself = item.name === "ask_user" && item.result !== null // the answers are the whole point
  const rest = item.label.startsWith(item.name) ? item.label.slice(item.name.length) : item.label
  const argument = oneLine(rest.slice(0, 2000).replace(/^\(/, "").replace(/\)$/, ""))
  const Icon = ICONS.find(([names]) => names.test(item.name))?.[1] ?? Wrench
  return (
    <li data-tool className="mt-0.5 [:not([data-tool])+&]:mt-3">
      <Collapsible open={open ?? opensItself} onOpenChange={setOpen}>
        <CollapsibleTrigger className="group -mx-2 flex w-[calc(100%+1rem)] text-left items-center gap-2.5 rounded-lg px-2 py-1 text-[0.8125rem] text-muted-foreground hover:bg-muted hover:text-foreground pointer-coarse:py-2">
          <Icon aria-hidden className={cn("size-4 shrink-0", item.result === null && "working-mark text-signal")} />
          {item.agent && <span className="shrink-0">{oneLine(item.agent)}</span>}
          <span className="shrink-0 text-foreground">{oneLine(item.name)}</span>
          <span className="min-w-0 flex-1 truncate font-mono text-xs">{argument.slice(0, 300)}</span>
          {item.result === null && <span className="sr-only">(no result yet)</span>}
          <ChevronRight aria-hidden className="size-3.5 shrink-0 transition-transform group-data-panel-open:rotate-90" />
        </CollapsibleTrigger>
        <CollapsibleContent className="mt-1 mb-2.5 grid gap-2 rounded-lg border bg-card p-3 sm:ml-6.5">
          {argument.length > 60 && <LongText text={item.label} className="border-b pb-2" />}
          {item.result === null ? <p className="text-sm text-muted-foreground">No result yet.</p> : <LongText text={item.result || "(no output)"} />}
        </CollapsibleContent>
      </Collapsible>
    </li>
  )
}
