import { CircleAlert, CircleCheck } from "lucide-react"
import type { ReactNode } from "react"
import { cn } from "@/lib/cn"

/** Nothing when there is nothing to say; the region stays so that screen readers hear what appears in it. */
export function ErrorNote({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div role="alert" className={cn("flex gap-2 rounded-lg bg-destructive-wash px-3 py-2 text-sm [overflow-wrap:anywhere]", className, !children && "hidden")}>
      {children && <><CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-destructive" /><div>{children}</div></>}
    </div>
  )
}

export function DoneNote({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div role="status" className={cn("flex gap-2 rounded-lg bg-good-wash px-3 py-2 text-sm [overflow-wrap:anywhere]", className, !children && "hidden")}>
      {children && <><CircleCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-good" /><div>{children}</div></>}
    </div>
  )
}
