import { cva, type VariantProps } from "class-variance-authority"
import type { ComponentProps } from "react"
import { cn } from "@/lib/cn"

export const buttonLook = cva(
  "inline-flex min-h-9 items-center justify-center gap-2 rounded-md px-3.5 py-1.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-55",
  {
    variants: {
      look: {
        primary: "bg-primary text-on-primary hover:brightness-110",
        plain: "border border-border bg-background hover:bg-surface",
        quiet: "text-muted hover:bg-surface hover:text-foreground",
        danger: "border border-bad text-bad hover:bg-bad-wash",
      },
      size: { normal: "", small: "min-h-8 px-2.5 py-1" },
    },
    defaultVariants: { look: "plain", size: "normal" },
  },
)

export function Button({ look, size, className, type = "button", ...props }: ComponentProps<"button"> & VariantProps<typeof buttonLook>) {
  return <button type={type} className={cn(buttonLook({ look, size }), className)} {...props} />
}
