import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useRef, useState, type ReactNode } from "react"
import { Link, useNavigate, useSearchParams } from "react-router"
import { Outside, Page } from "@/components/page"
import { RepoPicker } from "@/components/repo-picker"
import { Button } from "@/components/ui/button"
import { Field, Input, Textarea } from "@/components/ui/field"
import { ErrorNote } from "@/components/ui/notes"
import { api, ApiError, segment } from "@/lib/api"
import { useAction } from "@/lib/action"
import { repos } from "@/lib/queries"
import { safeHref } from "@/lib/text"
import { promptProblem } from "@/session/store"

const inline = "font-semibold underline underline-offset-2"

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

  return (
    <Page title="New session">
      <form ref={form} className="grid max-w-2xl gap-5" onSubmit={(e) => {
        e.preventDefault()
        void start()
      }}>
        <div className="grid gap-5 sm:grid-cols-[2fr_1fr] sm:items-start">
          <div className="grid gap-2"><RepoPicker value={repo} onChange={setRepo} /></div>
          <Field label="Start from branch">
            {(ids) => <Input {...ids} value={branch} onChange={(e) => setBranch(e.target.value)} placeholder={known?.default_branch ?? "the default branch"} autoCapitalize="off" spellCheck={false} maxLength={255} />}
          </Field>
        </div>
        <Field label="What should it do?" help="Ctrl+Enter starts the session. It works on a new branch and opens no pull request until you ask.">
          {(ids) => (
            <Textarea {...ids} required rows={8} value={prompt} autoFocus={Boolean(repo)}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault()
                  form.current?.requestSubmit()
                }
              }} />
          )}
        </Field>
        <ErrorNote>{tooLong || (problem && <>{problem} {remedy(error)}</>)}</ErrorNote>
        <div><Button type="submit" look="primary" disabled={busy || !prompt.trim()}>{busy ? "Starting…" : "Start session"}</Button></div>
      </form>
    </Page>
  )
}
