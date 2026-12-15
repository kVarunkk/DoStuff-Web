import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useRef, useState, type ReactNode } from "react"
import { Link, useNavigate, useSearchParams } from "react-router"
import { Outside, usePageTitle } from "@/components/page"
import { RepoPicker } from "@/components/repo-picker"
import { Button } from "@/components/ui/button"
import { Field, Input } from "@/components/ui/field"
import { ErrorNote } from "@/components/ui/notes"
import { api, ApiError, segment } from "@/lib/api"
import { useAction } from "@/lib/action"
import { sends } from "@/lib/keys"
import { repos } from "@/lib/queries"
import { safeHref } from "@/lib/text"
import { promptProblem } from "@/session/store"

const inline = "font-medium underline underline-offset-2"

/** Where to fix what stopped the session from starting. */
function remedy(error: unknown): ReactNode {
  if (!(error instanceof ApiError)) return null
  if (error.code === "missing_model") return <Link to="/settings/agent" className={inline}>Choose a model</Link>
  if (error.code === "missing_model_key") return <Link to="/settings/keys" className={inline}>Add a model key</Link>
  const install = safeHref(error.extra.install_url)
  return error.code === "app_not_installed" && install ? <Outside href={install} className={inline}>Install the GitHub App</Outside> : null
}

export function NewSessionPage() {
  const [query] = useSearchParams()
  const [repo, setRepo] = useState(query.get("repo") ?? "")
  const [branch, setBranch] = useState("")
  const [prompt, setPrompt] = useState("")
  const [tooLong, setTooLong] = useState("")
  const form = useRef<HTMLFormElement>(null)
  const sent = useRef(false) // two fast clicks start one session
  const navigate = useNavigate()
  const client = useQueryClient()
  const { busy, error, problem, run } = useAction()
  const known = useQuery(repos).data?.installations.flatMap((one) => one.repos).find((one) => one.full_name.toLowerCase() === repo.trim().toLowerCase())

  async function start() {
    const over = promptProblem(prompt)
    setTooLong(over)
    if (over || sent.current) return
    sent.current = true
    await run(async () => {
      const made = await api<{ id: string }>("POST", "/sessions", {
        body: { repo: repo.trim(), prompt, ...(branch.trim() ? { base_branch: branch.trim() } : {}) },
      })
      void client.invalidateQueries({ queryKey: ["sessions"] })
      await navigate(`/sessions/${segment(made.id)}`)
    })
    sent.current = false
  }

  usePageTitle("New session")
  return (
    <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col px-4 py-6 sm:px-6 lg:pt-[22vh]">
      <h1 className="text-xl font-semibold lg:text-center lg:text-2xl">New session</h1>
      <form ref={form} className="mt-5 grid gap-3" onSubmit={(e) => {
        e.preventDefault()
        void start()
      }}>
        <div className="rounded-2xl border bg-raised shadow-sm shadow-black/5 focus-within:border-muted/60">
          <label htmlFor="prompt" className="sr-only">What should it do?</label>
          <textarea id="prompt" aria-describedby="prompt-help" required rows={5} value={prompt} autoFocus={Boolean(repo)} placeholder="What should it do?"
            className="block field-sizing-content max-h-[50dvh] min-h-32 w-full resize-none bg-transparent px-4 pt-3.5 pb-2 text-base leading-relaxed outline-none placeholder:text-muted"
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (!sends(e)) return
              e.preventDefault()
              form.current?.requestSubmit()
            }} />
          <div className="grid gap-3 border-t p-3 sm:grid-cols-[2fr_1.3fr_auto] sm:items-end">
            <div className="grid gap-2"><RepoPicker value={repo} onChange={setRepo} /></div>
            <Field label="Start from branch">
              {(ids) => <Input {...ids} value={branch} onChange={(e) => setBranch(e.target.value)} placeholder={known?.default_branch ?? "the default branch"} autoCapitalize="off" spellCheck={false} maxLength={255} />}
            </Field>
            <Button type="submit" look="primary" busy={busy} disabled={!prompt.trim()}>Start session</Button>
          </div>
        </div>
        <p id="prompt-help" className="text-sm text-muted lg:text-center">It works on a new branch and opens no pull request until you ask.</p>
        <ErrorNote>{tooLong || (problem && <>{problem} {remedy(error)}</>)}</ErrorNote>
      </form>
    </div>
  )
}
