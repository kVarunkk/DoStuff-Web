import { NavLink, Outlet } from "react-router"
import { cn } from "@/lib/cn"

const PAGES = [
  ["keys", "Model keys"], ["agent", "Agent"], ["mcp", "MCP servers"], ["secrets", "App secrets"], ["tokens", "CI tokens"],
] as const

export function SettingsLayout() {
  return (
    <div className="mx-auto max-w-6xl md:grid md:grid-cols-[12rem_1fr]">
      <nav aria-label="Settings" className="flex gap-1 overflow-x-auto px-4 pt-4 md:flex-col md:pt-9">
        {PAGES.map(([path, name]) => (
          <NavLink key={path} to={`/settings/${path}`} className={({ isActive }) =>
            cn("rounded-md px-3 py-1.5 text-sm whitespace-nowrap", isActive ? "bg-surface font-semibold" : "text-muted hover:text-foreground")}>
            {name}
          </NavLink>
        ))}
      </nav>
      <div className="min-w-0"><Outlet /></div>
    </div>
  )
}
