import { useState } from "react"
import { cn } from "@/lib/cn"
import { count } from "@/lib/text"
import { Button } from "./ui/button"

const STEP = 8000

/** Text as it is, a part at a time: one line of a tool's output can be a megabyte. */
export function LongText({ text, className }: { text: string; className?: string }) {
  const [shown, setShown] = useState(STEP)
  const rest = text.length - shown
  return (
    <div className={className}>
      <pre className="font-mono text-xs leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">{text.slice(0, shown)}</pre>
      {rest > 0 && (
        <Button variant="outline" size="sm" className={cn("mt-2")} onClick={() => setShown(shown * 4)}>
          Show more ({count(rest)} characters left)
        </Button>
      )}
    </div>
  )
}
