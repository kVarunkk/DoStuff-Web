import { CircleAlert, CircleCheck } from "lucide-react"
import type { ReactNode } from "react"
import { cn } from "@/lib/cn"

/** Nothing when there is nothing to say; the region stays so that screen readers hear what appears in it. */
export function ErrorNote({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div role="alert" className={cn(!children && "hidden", "flex gap-2 rounded-md bg-bad-wash px-3 py-2 text-sm [overflow-wrap:anywhere]", className)}>
      {children && <><CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-bad" /><div>{children}</div></>}
    </div>
  )
}

export function DoneNote({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div role="status" className={cn(!children && "hidden", "flex gap-2 rounded-md bg-good-wash px-3 py-2 text-sm [overflow-wrap:anywhere]", className)}>
      {children && <><CircleCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-good" /><div>{children}</div></>}
    </div>
  )
}

export function Loading({ children = "Loading…" }: { children?: ReactNode }) {
  return <p role="status" className="py-8 text-sm text-muted">{children}</p>
}
