import { LoaderCircle } from "lucide-react"
import type { ReactNode } from "react"
import { cn } from "@/lib/cn"

/** The shape of what is on its way, as tall as the real thing so that nothing moves when it comes. */
export function Waiting({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div role="status" aria-busy className={cn("relative", className)}>
      <span className="sr-only">One moment</span>
      <div aria-hidden className="contents">{children}</div>
    </div>
  )
}

export function Bone({ className }: { className?: string }) {
  return <span className={cn("bone block h-3 rounded-md", className)} />
}

const LINE = { base: "h-[1.40625rem]", sm: "h-5", small: "h-[1.21875rem]" } // the line heights of the text they stand for
type Line = keyof typeof LINE
const WIDTHS = ["w-2/5", "w-3/5", "w-1/3", "w-1/2"]

/** A line of text of that size. */
export function BoneLine({ size = "base", className }: { size?: Line; className?: string }) {
  return <span className={cn("flex items-center", LINE[size])}><Bone className={className ?? "w-2/5"} /></span>
}

/** A list in its card: a row has these lines, and a button at its end. */
export function RowsWaiting({ rows = 3, lines, row = "py-3", action = true, className }: {
  rows?: number; lines: readonly Line[]; row?: string; action?: boolean; className?: string
}) {
  return (
    <Waiting className={className}>
      <div className="divide-y overflow-hidden rounded-xl border bg-raised">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className={cn("flex items-center justify-between gap-3 px-4", row)}>
            <div className="min-w-0 flex-1">{lines.map((size, j) => <BoneLine key={j} size={size} className={WIDTHS[(i + j * 2) % WIDTHS.length]} />)}</div>
            {action && <Bone className="h-8 w-16 rounded-lg pointer-coarse:h-10" />}
          </div>
        ))}
      </div>
    </Waiting>
  )
}

/** A form field with its label. */
export function FieldBone({ box = "h-10 sm:h-9", help = false }: { box?: string; help?: boolean }) {
  return (
    <div className="grid gap-1.5">
      <BoneLine size="sm" className="w-24" />
      <Bone className={cn("w-full rounded-lg", box)} />
      {help && <BoneLine size="sm" className="w-3/5" />}
    </div>
  )
}

export function Spinner({ className }: { className?: string }) {
  return <LoaderCircle aria-hidden className={cn("size-4 motion-safe:animate-spin", className)} />
}
