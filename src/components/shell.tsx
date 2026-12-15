import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { Moon, Plus, Sun } from "lucide-react"
import { useEffect, useState } from "react"
import { Link, NavLink, Outlet, useLocation, useRouteError } from "react-router"
import { api, ApiError, sentence, signInUrl } from "@/lib/api"
import { useAction } from "@/lib/action"
import { cn } from "@/lib/cn"
import { goTo } from "@/lib/navigate"
import { me, retry } from "@/lib/queries"
import { SignInPage } from "@/pages/signed-out"
import { Button, buttonLook } from "./ui/button"
import { ErrorNote, Loading } from "./ui/notes"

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
  if (leaving) return <Centered><Loading>Going to GitHub to sign in…</Loading></Centered>
  if (code) return <SignInPage />
  if (check.error && !check.data) {
    return (
      <Centered>
        <ErrorNote>{sentence(check.error)}</ErrorNote>
        <Button className="mt-4" onClick={() => void check.refetch()}>Try again</Button>
      </Centered>
    )
  }
  if (!check.data) return <Centered><Loading /></Centered>
  return (
    <div className="flex h-full flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-10 focus:bg-background focus:p-3">Skip to the page</a>
      <Header />
      <main id="main" tabIndex={-1} className="relative min-h-0 flex-1 overflow-y-auto outline-none"><Outlet /></main>
    </div>
  )
}

function Centered({ children }: { children: React.ReactNode }) {
  return <main className="mx-auto max-w-md px-4 py-24">{children}</main>
}

function Header() {
  const user = useQuery(me).data
  const signOut = useAction()
  const link = ({ isActive }: { isActive: boolean }) =>
    cn("rounded-md px-2.5 py-1.5 text-sm", isActive ? "bg-surface font-semibold" : "text-muted hover:text-foreground")
  return (
    <header className="flex flex-wrap items-center gap-x-1 gap-y-1 border-b px-4 py-2 sm:gap-x-4">
      <Link to="/" className="mr-1 flex items-center gap-2 font-semibold"><img src="/icon.svg" alt="" className="size-6" />dostuff</Link>
      <nav aria-label="Main" className="order-last flex w-full items-center gap-0.5 overflow-x-auto sm:order-none sm:w-auto">
        <NavLink to="/" end className={link}>Sessions</NavLink>
        <NavLink to="/repos" className={link}>Repositories</NavLink>
        <NavLink to="/memory" className={link}>Memory</NavLink>
        <NavLink to="/settings" className={link}>Settings</NavLink>
      </nav>
      <div className="ml-auto flex items-center sm:gap-2">
        <Link to="/sessions/new" className={buttonLook({ look: "primary", size: "small" })}><Plus aria-hidden className="size-4" />New session</Link>
        <ThemeButton />
        {user && (
          <span className="hidden items-center gap-2 text-sm md:flex">
            {user.avatar_url && <img src={user.avatar_url} alt="" className="size-6 rounded-full" referrerPolicy="no-referrer" />}
            {user.login}
          </span>
        )}
        <Button look="quiet" size="small" disabled={signOut.busy}
          onClick={() => signOut.run(async () => {
            await api("POST", "/auth/logout")
            goTo("/signed-out") // a full load, so nothing of this account stays in memory
          })}>
          Sign out
        </Button>
      </div>
      <ErrorNote className="w-full">{signOut.problem}</ErrorNote>
    </header>
  )
}

function ThemeButton() {
  const [theme, setTheme] = useState(document.documentElement.dataset.theme === "light" ? "light" : "dark")
  const other = theme === "light" ? "dark" : "light"
  return (
    <Button look="quiet" size="small" aria-label={`Use the ${other} theme`} onClick={() => {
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
