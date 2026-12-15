import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { Page } from "@/components/page"
import { SecretInput } from "@/components/secret-input"
import { Button } from "@/components/ui/button"
import { Confirm } from "@/components/confirm"
import { DoneNote, ErrorNote } from "@/components/notes"
import { RowsWaiting } from "@/components/waiting"
import { useAction } from "@/lib/action"
import { api, segment, sentence } from "@/lib/api"
import { modelKeys } from "@/lib/queries"
import { useSecret } from "@/lib/secret"
import { day } from "@/lib/text"
import type { ModelKey } from "@/lib/types"

export function KeysPage() {
  const list = useQuery(modelKeys)
  return (
    <Page title="Model keys" intro="The agent's model runs on your own account with the provider. A key is checked, then kept encrypted on the server: it is never shown again, and never reaches a sandbox.">
      {list.error && <ErrorNote>{sentence(list.error)}</ErrorNote>}
      {list.isPending && <RowsWaiting rows={4} lines={["base", "sm"]} row="py-4" />}
      {list.data && (
        <ul className="divide-y overflow-hidden rounded-xl border bg-card [&>li]:px-4">
          {list.data.providers.map((provider) => (
            <Provider key={provider} provider={provider} stored={list.data.keys.find((key) => key.provider === provider)} />
          ))}
        </ul>
      )}
    </Page>
  )
}

function Provider({ provider, stored }: { provider: string; stored: ModelKey | undefined }) {
  const client = useQueryClient()
  const [open, setOpen] = useState(false)
  const [done, setDone] = useState("")
  const [deleting, setDeleting] = useState(false)
  const secret = useSecret()
  const { busy, problem, run, clear } = useAction()
  const reload = () => client.invalidateQueries({ queryKey: modelKeys.queryKey })

  async function save() {
    const key = secret.take()
    setDone("")
    const saved = await run(async () => {
      await api("PUT", `/me/model-keys/${segment(provider)}`, { body: { key } })
      await reload()
    })
    if (saved) {
      setOpen(false)
      setDone(`${provider} accepted the key. It is stored.`)
    }
  }

  return (
    <li className="py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-medium">{provider}</h2>
          <p className="text-sm text-muted-foreground">{stored ? <>Stored, ends in <span className="font-mono">{stored.last4}</span>, since {day(stored.updated_at)}</> : "Not stored"}</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" aria-expanded={open} aria-label={stored ? `Replace the ${provider} key` : `Add key for ${provider}`} onClick={() => {
            setOpen(!open)
            setDone("")
            secret.take()
            clear()
          }}>{stored ? "Replace" : "Add key"}</Button>
          {stored && <Button size="sm" variant="ghost" aria-label={`Delete the ${provider} key`} onClick={() => setDeleting(true)}>Delete</Button>}
        </div>
      </div>
      {open && (
        <form noValidate className="mt-3 grid max-w-lg gap-3" onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}>
          <SecretInput label={`API key for ${provider}`} secret={secret} />
          <div><Button type="submit" busy={busy} disabled={!secret.value.trim()}>Save key</Button></div>
        </form>
      )}
      <ErrorNote className="mt-3">{problem}</ErrorNote>
      <DoneNote className="mt-3">{done}</DoneNote>
      {deleting && (
        <Confirm title={`Delete the ${provider} key?`} action="Delete key" onClose={() => setDeleting(false)} onConfirm={async () => {
          await api("DELETE", `/me/model-keys/${segment(provider)}`)
          setDone("")
          await reload()
        }}>
          Sessions with a model from {provider} stop working until you add a key again.
        </Confirm>
      )}
    </li>
  )
}
