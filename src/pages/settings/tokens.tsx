import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { Page } from "@/components/page"
import { Button } from "@/components/ui/button"
import { Confirm } from "@/components/confirm"
import { FormField } from "@/components/form"
import { Input } from "@/components/ui/input"
import { ErrorNote } from "@/components/notes"
import { RowsWaiting } from "@/components/waiting"
import { useAction } from "@/lib/action"
import { api, segment, sentence } from "@/lib/api"
import { tokens } from "@/lib/queries"
import { age, day, oneLine } from "@/lib/text"
import type { ApiToken } from "@/lib/types"

const KIND = { ci: "CI token", cli: "Terminal", web: "Browser" }
const nameOf = (token: ApiToken) => (token.current ? "This browser" : oneLine(token.name) || "Unnamed")

export function TokensPage() {
  const client = useQueryClient()
  const list = useQuery(tokens)
  const [made, setMade] = useState<{ name: string; token: string } | null>(null) // only here, until the page is left
  const [revoking, setRevoking] = useState<ApiToken | null>(null)
  const reload = () => client.invalidateQueries({ queryKey: tokens.queryKey })
  return (
    <Page title="CI tokens" intro="A token lets a script or a CI job start and watch sessions as you, with DOSTUFF_TOKEN.">
      {made ? <NewToken {...made} onClose={() => setMade(null)} /> : <CreateForm onMade={(token) => {
        setMade(token)
        void reload()
      }} />}
      <section aria-labelledby="tokens-title">
        <h2 id="tokens-title" className="text-sm font-semibold">Everything signed in as you</h2>
        {list.error && <ErrorNote className="mt-3">{sentence(list.error)}</ErrorNote>}
        {list.isPending && <RowsWaiting className="mt-3" lines={["base", "sm"]} />}
        <ul className="mt-3 empty:hidden divide-y overflow-hidden rounded-xl border bg-card [&>li]:px-4">
          {list.data?.map((token) => (
            <li key={token.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="font-medium [overflow-wrap:anywhere]">{nameOf(token)}</p>
                <p className="text-sm text-muted-foreground">
                  {KIND[token.kind]}, ends in <span className="font-mono">{token.last4}</span>. Made {day(token.created_at)}, {token.last_used_at ? `last used ${age(token.last_used_at)}` : "never used"}{token.expires_at && `, expires ${day(token.expires_at)}`}.
                </p>
              </div>
              {token.current
                ? <span className="text-sm text-muted-foreground">Sign out to end it</span>
                : <Button size="sm" variant="destructive" aria-label={`Revoke ${nameOf(token)}, ending in ${token.last4}`} onClick={() => setRevoking(token)}>Revoke</Button>}
            </li>
          ))}
        </ul>
      </section>
      {revoking && (
        <Confirm title={`Revoke ${nameOf(revoking)}?`} action="Revoke" onClose={() => setRevoking(null)} onConfirm={async () => {
          await api("DELETE", `/me/tokens/${segment(revoking.id)}`)
          await reload()
        }}>
          Whatever uses it is signed out at once. This can't be undone.
        </Confirm>
      )}
    </Page>
  )
}

function CreateForm({ onMade }: { onMade: (token: { name: string; token: string }) => void }) {
  const [name, setName] = useState("")
  const [days, setDays] = useState("90")
  const { busy, problem, run } = useAction()
  return (
    <form noValidate className="grid max-w-xl gap-4" onSubmit={(e) => {
      e.preventDefault()
      void run(async () => {
        const { token } = await api<{ token: string }>("POST", "/me/tokens", { body: { name: name.trim(), expires_in_days: Number(days) } })
        onMade({ name: name.trim(), token })
      })
    }}>
      <div className="grid gap-4 sm:grid-cols-[2fr_1fr] sm:items-start">
        <FormField label="Name" help="What will use it, such as “nightly build”.">
          {(ids) => <Input {...ids} required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />}
        </FormField>
        <FormField label="Days until it expires">
          {(ids) => <Input {...ids} inputMode="numeric" required maxLength={3} autoComplete="off" value={days} onChange={(e) => setDays(e.target.value.replace(/\D/g, ""))} />}
        </FormField>
      </div>
      <ErrorNote>{problem}</ErrorNote>
      <div><Button type="submit" busy={busy} disabled={!name.trim() || Number(days) < 1 || Number(days) > 365}>Create token</Button></div>
    </form>
  )
}

function NewToken({ name, token, onClose }: { name: string; token: string; onClose: () => void }) {
  const [copied, setCopied] = useState("")
  return (
    <section aria-labelledby="new-token" className="max-w-xl rounded-xl border border-signal/60 bg-signal-wash p-4">
      <h2 id="new-token" className="font-semibold">Copy “{name}” now. It is shown once.</h2>
      <div className="mt-3 flex gap-2">
        <Input readOnly aria-label="The new token" value={token} autoComplete="off" className="font-mono" onFocus={(e) => e.target.select()} />
        <Button onClick={() => {
          navigator.clipboard.writeText(token).then(() => setCopied("Copied"), () => setCopied("Select it and copy"))
        }}>{copied || "Copy"}</Button>
      </div>
      <Button variant="outline" className="mt-3" onClick={onClose}>I've copied it</Button>
    </section>
  )
}
