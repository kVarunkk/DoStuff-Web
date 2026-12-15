import { useId, type ReactNode } from "react"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { cn } from "@/lib/cn"

type Ids = { id: string; "aria-describedby": string | undefined }

/** A label, its control and a line of help, tied together for screen readers. */
export function FormField({ label, help, children }: { label: string; help?: ReactNode; children: (ids: Ids) => ReactNode }) {
  const id = useId()
  const helpId = `${id}-help`
  return (
    <Field role="presentation" className="gap-1.5">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {children({ id, "aria-describedby": help ? helpId : undefined })}
      {help && <FieldDescription id={helpId} className="mt-0! leading-5">{help}</FieldDescription>}
    </Field>
  )
}

/** One of a short list. As wide as it is told to be, not as its current choice. */
export function Choice<T extends string>({ value, onChange, options, className, ...ids }: {
  value: T
  onChange: (value: T) => void
  options: readonly (readonly [value: T, name: string])[]
  className?: string
  "aria-label"?: string
} & Partial<Ids>) {
  return (
    <Select value={value} onValueChange={(next) => next !== null && onChange(next as T)} items={options.map(([one, name]) => ({ value: one, label: name }))}>
      <SelectTrigger className={cn("w-full", className)} {...ids}><SelectValue /></SelectTrigger>
      <SelectContent alignItemWithTrigger={false}>
        {options.map(([one, name]) => <SelectItem key={one} value={one}>{name}</SelectItem>)}
      </SelectContent>
    </Select>
  )
}
