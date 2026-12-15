import { useEffect, type ReactNode } from "react"

export function usePageTitle(title: string): void {
  useEffect(() => {
    document.title = title ? `${title} | dostuff` : "dostuff"
  }, [title])
}

export function Page({ title, intro, actions, children }: { title: string; intro?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  usePageTitle(title)
  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{title}</h1>
        {actions}
      </div>
      {intro && <div className="mt-2 max-w-[70ch] text-muted">{intro}</div>}
      <div className="mt-6 grid gap-8">{children}</div>
    </div>
  )
}

/** The outside world, in a new tab that can't reach back. */
export function Outside({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return <a href={href} target="_blank" rel="noopener noreferrer" className={className ?? "text-primary underline underline-offset-2"}>{children}</a>
}
