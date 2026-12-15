import { cn } from "@/lib/cn"
import type { SessionStatus } from "@/lib/types"

const LOOK: Record<SessionStatus, { word: string; dot: string }> = {
  queued: { word: "Queued", dot: "border-2 border-muted" },
  starting: { word: "Starting", dot: "border-2 border-primary working-mark" },
  running: { word: "Working", dot: "bg-primary working-mark" },
  idle: { word: "Ready", dot: "bg-good" },
  stopped: { word: "Stopped", dot: "bg-muted" },
  failed: { word: "Failed", dot: "bg-bad" },
}

export const statusWord = (status: SessionStatus): string => LOOK[status]?.word ?? status

export function Status({ status }: { status: SessionStatus }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm whitespace-nowrap">
      <span aria-hidden className={cn("size-2.5 rounded-full", LOOK[status]?.dot)} />
      {statusWord(status)}
    </span>
  )
}
