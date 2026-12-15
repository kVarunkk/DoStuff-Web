import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { Page } from "@/components/page"
import { RepoPicker } from "@/components/repo-picker"
import { SecretInput } from "@/components/secret-input"
import { Button } from "@/components/ui/button"
import { Confirm } from "@/components/confirm"
import { FormField } from "@/components/form"
import { Input } from "@/components/ui/input"
import { DoneNote, ErrorNote } from "@/components/notes"
import { RowsWaiting } from "@/components/waiting"
import { useAction } from "@/lib/action"
import { api, segment, sentence } from "@/lib/api"
import { secrets } from "@/lib/queries"
import { useSecret } from "@/lib/secret"
import type { ProxySecret } from "@/lib/types"

const pathOf = (repo: string, name: string) =>
  `/me/proxy-secrets/${repo.trim().split("/").map(segment).join("/")}/${segment(name.trim())}`

export function SecretsPage() {
  const client = useQueryClient()
  const list = useQuery(secrets)
  const [deleting, setDeleting] = useState<ProxySecret | null>(null)
  const reload = () => client.invalidateQueries({ queryKey: secrets.queryKey })
  const byRepo = Object.entries(Object.groupBy(list.data ?? [], (secret) => secret.repo))
  return (
    <Page title="App secrets" intro="Keys that a repository's code needs while the agent runs it, such as a test key for a payment service. The server adds the key to requests to one address. The sandbox never sees it.">
      <AddForm existing={list.data ?? []} onSaved={reload} />
      {list.error && <ErrorNote>{sentence(list.error)}</ErrorNote>}
      {list.isPending && <RowsWaiting lines={["sm", "sm", "sm"]} />}
      {list.data?.length === 0 && <p className="text-muted-foreground">No secrets yet.</p>}
      {byRepo.map(([repo, rows = []]) => (
        <section key={repo} aria-label={`Secrets of ${repo}`}>
          <h2 className="text-sm font-semibold [overflow-wrap:anywhere]">{repo}</h2>
          <ul className="mt-2 divide-y overflow-hidden rounded-xl border bg-card [&>li]:px-4">
            {rows.map((secret) => (
              <li key={secret.name} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0 text-sm [overflow-wrap:anywhere]">
                  <p className="font-medium">{secret.name}</p>
                  <p className="text-muted-foreground">{secret.url}</p>
                  <p className="text-muted-foreground"><span className="font-mono">{secret.header}</span>, the key ends in <span className="font-mono">{secret.last4}</span></p>
                </div>
                <Button size="sm" variant="ghost" aria-label={`Delete ${secret.name} of ${repo}`} onClick={() => setDeleting(secret)}>Delete</Button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {deleting && (
        <Confirm title={`Delete ${deleting.name}?`} action="Delete secret" onClose={() => setDeleting(null)} onConfirm={async () => {
          await api("DELETE", pathOf(deleting.repo, deleting.name))
          await reload()
        }}>
          Code of {deleting.repo} that calls {deleting.url} in a session stops working.
        </Confirm>
      )}
    </Page>
  )
}

function AddForm({ existing, onSaved }: { existing: ProxySecret[]; onSaved: () => Promise<void> }) {
  const [repo, setRepo] = useState("")
  const [name, setName] = useState("")
  const [url, setUrl] = useState("")
  const [header, setHeader] = useState("Authorization: Bearer {key}")
  const [done, setDone] = useState("")
  const secret = useSecret()
  const { busy, problem, run } = useAction()
  const replaces = existing.some((one) => one.repo === repo.trim().toLowerCase() && one.name === name.trim())

  async function save() {
    const key = secret.take()
    setDone("")
    const saved = await run(async () => {
      await api("PUT", pathOf(repo, name), { body: { url: url.trim(), header: header.trim(), key } })
      await onSaved()
    })
    if (saved) {
      setDone(`Saved ${name.trim()} for ${repo.trim()}.`)
      setName("")
      setUrl("")
    }
  }

  return (
    <form noValidate aria-label="Add a secret" className="grid max-w-xl gap-4" onSubmit={(e) => {
      e.preventDefault()
      void save()
    }}>
      <RepoPicker value={repo} onChange={setRepo} />
      <FormField label="Name" help={replaces ? "This replaces the secret that has this name." : "Lower case letters, digits, - and _."}>
        {(ids) => <Input {...ids} required maxLength={40} value={name} autoCapitalize="off" autoComplete="off" spellCheck={false} onChange={(e) => setName(e.target.value.toLowerCase())} />}
      </FormField>
      <FormField label="Address" help="The key is only added to requests that start with it.">
        {(ids) => <Input {...ids} type="text" inputMode="url" autoCapitalize="off" autoComplete="off" spellCheck={false} required maxLength={500} value={url} placeholder="https://api.example.com/v1" onChange={(e) => setUrl(e.target.value)} />}
      </FormField>
      <FormField label="Header" help="{key} is where the key goes.">
        {(ids) => <Input {...ids} required value={header} spellCheck={false} className="font-mono" onChange={(e) => setHeader(e.target.value)} />}
      </FormField>
      <SecretInput label="Key" secret={secret} />
      <ErrorNote>{problem}</ErrorNote>
      <DoneNote>{done}</DoneNote>
      <div>
        <Button type="submit" busy={busy} disabled={!/^[^/\s]+\/[^/\s]+$/.test(repo.trim()) || !name.trim() || !url.trim() || !header.trim() || !secret.value.trim()}>
          {replaces ? "Replace secret" : "Save secret"}
        </Button>
      </div>
    </form>
  )
}
