import { Bot, ChevronDown, SquareTerminal } from "lucide-react"
import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { duration, plural } from "@/lib/text"
import type { Task } from "./feed"

/** What runs on next to the conversation: you can go on writing, look at it, or stop it. */
export function Tasks({ tasks, onStop }: { tasks: readonly Task[]; onStop: (task: Task) => void }) {
  const now = useNow()
  const waiting = tasks.filter((task) => task.waiting).length
  return (
    <details className="group rounded-xl border bg-raised text-sm" open={tasks.length < 3 || undefined}>
      <summary className="flex list-none items-center gap-2 rounded-xl px-3 py-2 [&::-webkit-details-marker]:hidden">
        <span aria-hidden className="working-mark size-2 rounded-full bg-accent" />
        <span className="font-medium">{tasks.length} running in the background</span>
        {waiting > 0 && <span className="text-warn">{plural(waiting, "waits", "wait")} for you</span>}
        <ChevronDown aria-hidden className="ml-auto size-4 text-muted transition-transform group-open:rotate-180" />
      </summary>
      <ul aria-label="Running in the background" className="max-h-44 overflow-y-auto border-t py-1">
        {tasks.map((task) => {
          const Icon = task.target === "agent" ? Bot : SquareTerminal
          return (
            <li key={`${task.target} ${task.id}`} className="flex items-center gap-2.5 py-1 pr-1.5 pl-3">
              <Icon aria-hidden className="size-4 shrink-0 text-muted" />
              <span className="min-w-0 truncate">{task.name}</span>
              <span className="hidden min-w-0 flex-1 truncate font-mono text-xs text-muted sm:block">{task.detail}</span>
              {task.startedAt !== null && <span className="ml-auto shrink-0 text-xs text-muted tabular-nums">{duration((now - task.startedAt) / 1000)}</span>}
              <Button look="quiet" size="small" aria-label={`Stop ${task.name}`} onClick={() => onStop(task)}>Stop</Button>
            </li>
          )
        })}
      </ul>
    </details>
  )
}

export function useNow(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  return now
}
