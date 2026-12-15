import { useState } from "react"
import { cn } from "@/lib/cn"
import { plural } from "@/lib/text"
import { Button } from "./ui/button"

const STEP = 400
const MAX_LINE = 2000

function look(line: string): string {
  if (/^(\+\+\+|---|diff |index |new file|deleted file|similarity|rename )/.test(line)) return "text-muted-foreground"
  if (line.startsWith("@@")) return "text-signal"
  if (line.startsWith("+")) return "bg-good-wash"
  if (line.startsWith("-")) return "bg-destructive-wash"
  return ""
}

/** A unified diff. The + and - at the start of each line say what the colour says. */
export function Diff({ text, label }: { text: string; label: string }) {
  const [shown, setShown] = useState(STEP)
  const lines = text.replace(/\n$/, "").split("\n")
  return (
    <div className="overflow-hidden rounded-lg border bg-card">
      <pre tabIndex={0} aria-label={label} className="overflow-x-auto py-1 font-mono text-xs leading-relaxed">
        <code className="inline-block min-w-full">
          {lines.slice(0, shown).map((line, i) => (
            <span key={i} className={cn("block px-3 whitespace-pre", look(line))}>
              {line.length > MAX_LINE ? `${line.slice(0, MAX_LINE)}… (line cut)` : line || " "}
            </span>
          ))}
        </code>
      </pre>
      {lines.length > shown && (
        <Button variant="outline" size="sm" className="m-2" onClick={() => setShown(shown + STEP * 5)}>
          Show more ({plural(lines.length - shown, "line")} left)
        </Button>
      )}
    </div>
  )
}
