import { keepPreviousData, useInfiniteQuery, useQuery } from "@tanstack/react-query"
import { Brain, FolderGit2, Layers, LogOut, Menu, Moon, Settings, SquarePen, Sun, X } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { Link, NavLink, Outlet, useLocation, useMatch, useRouteError } from "react-router"
import { api, ApiError, sentence, signInUrl } from "@/lib/api"
import { useAction } from "@/lib/action"
import { cn } from "@/lib/cn"
import { goTo } from "@/lib/navigate"
import { me, retry, sessions } from "@/lib/queries"
import { oneLine } from "@/lib/text"
import { SignInPage } from "@/pages/signed-out"
import { OpenMenu, useOpenMenu } from "./menu"
import { StatusDot, statusWord } from "./status"
import { Button, buttonLook } from "./ui/button"
import { ErrorNote } from "./ui/notes"
import { Bone, BoneLine, Spinner, Waiting } from "./ui/skeleton"

/** The signed-in frame. Each page asks first whether the browser is still signed in (REQ-1). */
export function Shell() {
  const { pathname, search } = useLocation()
  const check = useQuery({
    queryKey: ["check", pathname],
    queryFn: async () => {
      await api("GET", "/auth/check")
      return true
    },
    placeholderData: keepPreviousData, // the page opens while its check runs
    staleTime: 0, retry, refetchOnWindowFocus: false, refetchOnReconnect: false,
  })
  const code = check.error instanceof ApiError && check.error.needsSignIn ? check.error.code : ""
  const leaving = code === "unauthorized" && pathname !== "/"
  useEffect(() => {
    if (leaving) goTo(signInUrl(pathname + search))
  }, [leaving, pathname, search])

  if (code === "github_reauth_required") return <AccessLost returnTo={pathname + search} />
  if (leaving) return <Centered><p role="status" className="flex items-center justify-center gap-2.5 text-sm text-muted"><Spinner />Going to GitHub to sign in…</p></Centered>
  if (code) return <SignInPage />
  if (check.error && !check.data) {
    return (
      <Centered>
        <ErrorNote>{sentence(check.error)}</ErrorNote>
        <Button className="mt-4" onClick={() => void check.refetch()}>Try again</Button>
      </Centered>
    )
  }
  if (!check.data) return <Centered><Waiting className="appear flex justify-center text-muted"><Spinner className="size-5" /></Waiting></Centered>
  return <Frame />
}

function Centered({ children }: { children: React.ReactNode }) {
  return <main className="mx-auto max-w-md px-4 py-24">{children}</main>
}

/** The sidebar and the page. Below `lg` the sidebar is a drawer; a session has its own top bar, with the menu in it. */
function Frame() {
  const [open, setOpen] = useState(false)
  const session = useMatch("/sessions/:id")
  const inSession = session !== null && session.params.id !== "new"
  const wasOpen = useRef(false)
  useEffect(() => {
    if (wasOpen.current && !open) document.getElementById("menu-button")?.focus() // only now is it no longer inert
    wasOpen.current = open
  }, [open])
  const close = () => setOpen(false)
  return (
    <OpenMenu value={() => setOpen(true)}>
      <div className="flex h-full">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-30 focus:rounded-lg focus:bg-raised focus:p-3">Skip to the page</a>
        {open && <div aria-hidden className="fixed inset-0 z-20 bg-black/50 lg:hidden" onClick={close} />}
        <Sidebar open={open} onClose={close} />
        <div inert={open} className="flex min-w-0 flex-1 flex-col">
          {!inSession && (
            <div className="flex h-12 shrink-0 items-center gap-2 px-2 lg:hidden">
              <MenuButton />
              <Link to="/" className="font-semibold">dostuff</Link>
              <Link to="/sessions/new" aria-label="Start a new session" className={cn(buttonLook({ look: "quiet", size: "icon" }), "ml-auto")}><SquarePen aria-hidden className="size-4.5" /></Link>
            </div>
          )}
          <main id="main" tabIndex={-1} className={cn("relative min-h-0 flex-1 overflow-y-auto outline-none", !inSession && "[scrollbar-gutter:stable]")}><Outlet /></main>
        </div>
      </div>
    </OpenMenu>
  )
}

export function MenuButton() {
  const open = useOpenMenu()
  return <Button id="menu-button" look="quiet" size="icon" aria-label="Open the menu" className="lg:hidden" onClick={open}><Menu aria-hidden className="size-5" /></Button>
}

const NAV = [["/", "Sessions", Layers], ["/repos", "Repositories", FolderGit2], ["/memory", "Memory", Brain], ["/settings", "Settings", Settings]] as const

function Sidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const first = useRef<HTMLAnchorElement>(null)
  useEffect(() => {
    if (open) first.current?.focus()
  }, [open])
  const row = "flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm pointer-coarse:py-2.5"
  return (
    <aside onKeyDown={(e) => e.key === "Escape" && open && onClose()}
      className={cn("flex-col bg-sidebar lg:flex lg:w-66 lg:shrink-0 lg:border-r", open ? "fixed inset-y-0 left-0 z-30 flex w-[min(20rem,85vw)] shadow-2xl shadow-black/40" : "hidden")}>
      <div className="flex h-12 shrink-0 items-center justify-between px-3">
        <Link to="/" className="flex items-center gap-2 px-1 font-semibold tracking-tight"><img src="/icon.svg" alt="" className="size-5.5" />dostuff</Link>
        {open && <Button look="quiet" size="icon" aria-label="Close the menu" onClick={onClose}><X aria-hidden className="size-4.5" /></Button>}
      </div>
      <div className="px-2 pt-1">
        <Link ref={first} to="/sessions/new" onClick={() => open && onClose()} className={cn(buttonLook(), "w-full justify-start px-2.5")}><SquarePen aria-hidden className="size-4 text-muted" />New session</Link>
      </div>
      <nav aria-label="Main" className="grid gap-px px-2 pt-3">
        {NAV.map(([to, name, Icon]) => (
          <NavLink key={to} to={to} end={to === "/"} onClick={() => open && onClose()} className={({ isActive }) =>
            cn(row, isActive ? "bg-surface font-medium" : "text-muted hover:bg-surface/60 hover:text-foreground")}>
            <Icon aria-hidden className="size-4" />{name}
          </NavLink>
        ))}
      </nav>
      <Recent row={row} onPick={() => open && onClose()} />
      <Account />
    </aside>
  )
}

/** The newest sessions, with what they are doing now. */
function Recent({ row, onPick }: { row: string; onPick: () => void }) {
  const list = useInfiniteQuery(sessions(""))
  const rows = list.data?.pages.flat().slice(0, 30) ?? []
  return (
    <nav aria-label="Recent sessions" className="relative mt-5 min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable] pb-2 pl-2 max-lg:pr-2">
      {(rows.length > 0 || list.isPending) && <p className="px-2.5 pb-1 text-xs text-muted">Recent</p>}
      {list.isPending && (
        <Waiting className="grid gap-px">
          {["w-4/5", "w-3/5", "w-2/3", "w-1/2"].map((width) => <div key={width} className={row}><Bone className="size-2 rounded-full" /><span className="flex-1"><BoneLine size="sm" className={width} /></span></div>)}
        </Waiting>
      )}
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-px">
        {rows.map((one) => (
          <li key={one.id}>
            <NavLink to={`/sessions/${one.id}`} onClick={onPick} className={({ isActive }) =>
              cn(row, isActive ? "bg-surface" : "text-muted hover:bg-surface/60 hover:text-foreground")}>
              <StatusDot status={one.status} />
              <span className="truncate">{oneLine(one.title) || "Untitled session"}</span>
              <span className="sr-only">, {statusWord(one.status)}</span>
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}

function Account() {
  const user = useQuery(me).data
  const signOut = useAction()
  return (
    <div className="shrink-0 border-t p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
      <ErrorNote className="mb-2">{signOut.problem}</ErrorNote>
      <div className="flex items-center gap-1 pl-2.5">
        {!user && <Bone className="mr-1.5 size-6 rounded-full" />}
        {user?.avatar_url && <img src={user.avatar_url} alt="" className="mr-1.5 size-6 rounded-full" referrerPolicy="no-referrer" />}
        <span className="min-w-0 flex-1 truncate text-sm">{user ? user.login : <BoneLine size="sm" className="w-20" />}</span>
        <ThemeButton />
        <Button look="quiet" size="icon" aria-label="Sign out" title="Sign out" disabled={signOut.busy}
          onClick={() => signOut.run(async () => {
            await api("POST", "/auth/logout")
            goTo("/signed-out") // a full load, so nothing of this account stays in memory
          })}>
          <LogOut aria-hidden className="size-4" />
        </Button>
      </div>
    </div>
  )
}

function ThemeButton() {
  const [theme, setTheme] = useState(document.documentElement.dataset.theme === "light" ? "light" : "dark")
  const other = theme === "light" ? "dark" : "light"
  return (
    <Button look="quiet" size="icon" aria-label={`Use the ${other} theme`} title={`Use the ${other} theme`} onClick={() => {
      document.documentElement.dataset.theme = other
      try {
        localStorage.setItem("theme", other)
      } catch {
        // storage is blocked: it lasts until the next load
      }
      setTheme(other)
    }}>
      {theme === "light" ? <Moon aria-hidden className="size-4" /> : <Sun aria-hidden className="size-4" />}
    </Button>
  )
}

function AccessLost({ returnTo }: { returnTo: string }) {
  return (
    <Centered>
      <h1 className="text-2xl font-semibold">GitHub access was lost</h1>
      <p className="mt-2 text-muted">GitHub no longer accepts your sign-in, so your repositories can't be reached. Sign in again.</p>
      <a href={signInUrl(returnTo)} className={cn(buttonLook({ look: "primary" }), "mt-5")}>Sign in with GitHub</a>
    </Centered>
  )
}

/** Signed out while a page is open. The page stays, with what was typed in it. */
export function SignInAgain({ code }: { code: string }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 bg-bad-wash px-4 py-2 text-sm">
      <span>{code === "github_reauth_required" ? "GitHub access was lost." : "You're signed out."} Copy anything you typed, then sign in again.</span>
      <a className="font-semibold underline underline-offset-2" href={signInUrl(window.location.pathname + window.location.search)}>Sign in with GitHub</a>
    </div>
  )
}

export function Crashed() {
  const error = useRouteError()
  console.error(error)
  return (
    <Centered>
      <h1 className="text-2xl font-semibold">This page stopped working</h1>
      <p className="mt-2 text-muted">Your sessions aren't affected: they run on the server.</p>
      <Button look="primary" className="mt-5" onClick={() => window.location.reload()}>Reload the page</Button>
    </Centered>
  )
}
