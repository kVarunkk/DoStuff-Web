import { cn } from "@/lib/cn"
import { Loader2Icon } from "lucide-react"

function Spinner({ className, ...props }: React.ComponentProps<"svg">) {
  return (
    <Loader2Icon data-slot="spinner" aria-hidden className={cn("size-4 motion-safe:animate-spin", className)} {...props} />
  )
}

export { Spinner }
