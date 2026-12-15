import { useQuery, useQueryClient } from "@tanstack/react-query"
import { RefreshCw } from "lucide-react"
import { Link } from "react-router"
import { Outside, Page } from "@/components/page"
import { Button, buttonLook } from "@/components/ui/button"
import { ErrorNote, Loading } from "@/components/ui/notes"
import { sentence } from "@/lib/api"
import { freshRepos, repos } from "@/lib/queries"

export function ReposPage() {
  const client = useQueryClient()
  // GitHub sends people here right after an install, so this page never shows the server's minute-old list
  const list = useQuery({
    queryKey: ["repos", "fresh"],
    queryFn: async () => {
      const found = await freshRepos()
      client.setQueryData(repos.queryKey, found)
      return found
    },
    staleTime: 0, gcTime: 0, refetchOnWindowFocus: false,
  })
  return (
    <Page title="Repositories" intro="Where a session can work: the GitHub App is installed, and you can push."
      actions={
        <div className="flex gap-2">
          <Button disabled={list.isFetching} onClick={() => void list.refetch()}><RefreshCw aria-hidden className="size-4" />{list.isFetching ? "Refreshing…" : "Refresh"}</Button>
          {list.data && <Outside href={list.data.install_url} className={buttonLook({ look: "primary" })}>Install on more repositories</Outside>}
        </div>
      }>
      {list.error && <ErrorNote>{sentence(list.error)}</ErrorNote>}
      {list.isPending && <Loading>Asking GitHub…</Loading>}
      {list.data?.installations.length === 0 && (
        <p>The GitHub App isn't installed anywhere yet. Install it on the repositories you want sessions to work on, then come back.</p>
      )}
      {list.data?.installations.map((installation) => (
        <section key={installation.id} aria-labelledby={`account-${installation.id}`}>
          <h2 id={`account-${installation.id}`} className="text-lg font-semibold">{installation.account}</h2>
          {installation.repos.length === 0
            ? <p className="mt-2 text-muted">No repository here that you can push to.</p>
            : (
              <ul className="mt-2 divide-y border-y">
                {installation.repos.map((repo) => (
                  <li key={repo.full_name} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <span className="[overflow-wrap:anywhere]">
                      {repo.full_name}
                      <span className="ml-2 text-sm text-muted">{repo.default_branch}{repo.private && ", private"}</span>
                    </span>
                    <Link to={`/sessions/new?repo=${encodeURIComponent(repo.full_name)}`} aria-label={`Start a session on ${repo.full_name}`}
                      className={buttonLook({ size: "small" })}>Start a session</Link>
                  </li>
                ))}
              </ul>
            )}
        </section>
      ))}
    </Page>
  )
}
