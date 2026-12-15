import { useId, type ComponentProps, type ReactNode } from "react"
import { cn } from "@/lib/cn"

const box = "w-full rounded-lg border bg-raised px-3 text-base sm:text-sm placeholder:text-muted hover:border-muted/50 disabled:opacity-60"

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(box, "h-10 sm:h-9", className)} {...props} />
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={cn(box, "py-2 leading-relaxed", className)} {...props} />
}

export function Select({ className, ...props }: ComponentProps<"select">) {
  return <select className={cn(box, "h-10 pr-8 sm:h-9", className)} {...props} />
}

/** A label, its control and a line of help, tied together for screen readers. */
export function Field({ label, help, children }: {
  label: string
  help?: ReactNode
  children: (ids: { id: string; "aria-describedby": string | undefined }) => ReactNode
}) {
  const id = useId()
  const helpId = `${id}-help`
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      {children({ id, "aria-describedby": help ? helpId : undefined })}
      {help && <p id={helpId} className="text-sm text-muted">{help}</p>}
    </div>
  )
}
