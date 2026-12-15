import { cva, type VariantProps } from "class-variance-authority"
import type { ComponentProps } from "react"
import { cn } from "@/lib/cn"
import { Spinner } from "./skeleton"

export const buttonLook = cva(
  "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg text-sm font-medium whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-50",
  {
    variants: {
      look: {
        primary: "bg-primary text-on-primary hover:bg-primary/85",
        plain: "border bg-raised hover:bg-surface",
        quiet: "text-muted hover:bg-surface hover:text-foreground",
        danger: "border text-bad hover:bg-bad-wash",
      },
      size: {
        normal: "min-h-9 px-3.5 py-1.5 pointer-coarse:min-h-11",
        small: "min-h-8 px-2.5 py-1 pointer-coarse:min-h-10",
        icon: "size-8 pointer-coarse:size-10",
      },
    },
    defaultVariants: { look: "plain", size: "normal" },
  },
)

/** While `busy` it can't be pressed and turns a spinner, at the same width and under the same name. */
export function Button({ look, size, className, type = "button", busy, disabled, children, ...props }:
  ComponentProps<"button"> & VariantProps<typeof buttonLook> & { busy?: boolean }) {
  return (
    <button type={type} disabled={disabled || busy} aria-busy={busy || undefined} className={cn(buttonLook({ look, size }), busy && "relative", className)} {...props}>
      {busy ? <><span className="inline-flex items-center gap-1.5 opacity-0">{children}</span><Spinner className="absolute" /></> : children}
    </button>
  )
}
