import { cn } from "@/lib/cn"
import type { SessionStatus } from "@/lib/types"

const LOOK: Record<SessionStatus, { word: string; dot: string }> = {
  queued: { word: "Queued", dot: "border-[1.5px] border-muted-foreground" },
  starting: { word: "Starting", dot: "border-[1.5px] border-signal working-mark" },
  running: { word: "Working", dot: "bg-signal working-mark" },
  idle: { word: "Ready", dot: "bg-good" },
  stopped: { word: "Stopped", dot: "border-[1.5px] border-muted-foreground/60" },
  failed: { word: "Failed", dot: "bg-destructive" },
}

export const statusWord = (status: SessionStatus): string => LOOK[status]?.word ?? status

export function StatusDot({ status }: { status: SessionStatus }) {
  return <span aria-hidden className={cn("size-2 shrink-0 rounded-full", LOOK[status]?.dot)} />
}

export function Status({ status }: { status: SessionStatus }) {
  return <span className="inline-flex items-center gap-1.5 whitespace-nowrap"><StatusDot status={status} />{statusWord(status)}</span>
}
