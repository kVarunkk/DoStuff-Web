import { useSearchParams } from "react-router"
import { usePageTitle } from "@/components/page"
import { buttonVariants } from "@/components/ui/button"
import { ErrorNote } from "@/components/notes"
import { signInUrl } from "@/lib/api"

const REASONS: Record<string, string> = {
  sign_in_cancelled: "You cancelled the sign-in on GitHub.",
  bad_state: "The sign-in expired, or it was started in another browser.",
  github_error: "GitHub didn't complete the sign-in.",
}

function Welcome({ problem, children }: { problem?: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto flex max-w-xl flex-col items-start px-4 py-[14vh]">
      <img src="/icon.svg" alt="" className="size-12" />
      {children}
      <ErrorNote className="mt-5">{problem}</ErrorNote>
      <a href={signInUrl("/")} className={buttonVariants({ className: "mt-6 min-h-11 px-5 text-base" })}>
        {problem ? "Try again with GitHub" : "Sign in with GitHub"}
      </a>
    </main>
  )
}

/** `/` when signed out. */
export function SignInPage() {
  usePageTitle("")
  return (
    <Welcome>
      <h1 className="mt-5 text-3xl font-semibold">Give dostuff a task and a repository</h1>
      <p className="mt-3 max-w-[60ch] text-muted-foreground">
        It works in its own sandbox, on its own branch. Watch it here or from your terminal, answer when it asks, and open the pull request when you like the result.
      </p>
    </Welcome>
  )
}

export function SignedOutPage() {
  const [query] = useSearchParams()
  const code = query.get("error")
  usePageTitle("Signed out")
  return (
    <Welcome problem={code ? REASONS[code] ?? "The sign-in didn't work." : undefined}>
      <h1 className="mt-5 text-3xl font-semibold">{code ? "You aren't signed in" : "You're signed out"}</h1>
      {!code && <p className="mt-3 text-muted-foreground">Sessions that were running keep running.</p>}
    </Welcome>
  )
}
