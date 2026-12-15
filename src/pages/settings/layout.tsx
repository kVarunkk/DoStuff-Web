import { NavLink, Outlet } from "react-router"
import { cn } from "@/lib/cn"

const PAGES = [
  ["keys", "Model keys"], ["agent", "Agent"], ["mcp", "MCP servers"], ["secrets", "App secrets"], ["tokens", "CI tokens"],
] as const

export function SettingsLayout() {
  return (
    <div className="mx-auto max-w-5xl md:grid md:grid-cols-[11rem_minmax(0,1fr)]">
      <nav aria-label="Settings" className="flex gap-1 overflow-x-auto px-4 pt-2 md:flex-col md:gap-px md:pt-10">
        {PAGES.map(([path, name]) => (
          <NavLink key={path} to={`/settings/${path}`} className={({ isActive }) =>
            cn("rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap pointer-coarse:py-2.5", isActive ? "bg-muted" : "text-muted-foreground hover:text-foreground")}>
            {name}
          </NavLink>
        ))}
      </nav>
      <div className="min-w-0"><Outlet /></div>
    </div>
  )
}
