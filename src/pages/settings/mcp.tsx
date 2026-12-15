import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect, useState } from "react"
import { useSearchParams } from "react-router"
import { Page } from "@/components/page"
import { SecretInput } from "@/components/secret-input"
import { Button } from "@/components/ui/button"
import { Confirm } from "@/components/confirm"
import { Choice, FormField } from "@/components/form"
import { Input } from "@/components/ui/input"
import { DoneNote, ErrorNote } from "@/components/notes"
import { RowsWaiting } from "@/components/waiting"
import { useAction } from "@/lib/action"
import { api, segment, sentence } from "@/lib/api"
import { goTo } from "@/lib/navigate"
import { mcpServers } from "@/lib/queries"
import { useSecret } from "@/lib/secret"
import { oneLine } from "@/lib/text"
import type { McpServer } from "@/lib/types"

const HERE = "/settings/mcp"
const KIND = { oauth: "Signs in with OAuth", key: "Uses a key", none: "Needs no sign-in" }
const ENDINGS: Record<string, string> = {
  expired: "The sign-in took too long. Start it again.",
  changed: "The server was changed or removed while you were signing in.",
  other_browser: "The sign-in was finished in another browser. Start it again here.",
  not_completed: "The sign-in was not completed.",
  refused: "The server refused the sign-in. Try again.",
}

const SIGN_INS = [["oauth", "In the browser (OAuth)"], ["key", "With a key"], ["none", "It needs no sign-in"]] as const

type Ending = { ok: string; problem: string }

/** How the provider's sign-in ended (SRV-3), read once: a reload or a shared address doesn't say it again. */
function useEnding(): Ending {
  const [query, setQuery] = useSearchParams()
  const [ending] = useState<Ending>(() => {
    const name = oneLine(query.get("signed_in"))
    const error = query.get("error")
    const server = oneLine(query.get("server"))
    return {
      ok: name ? `Signed in to ${name}. Cloud sessions can use its tools.` : "",
      problem: error ? `${server ? `${server}: ` : ""}${ENDINGS[error] ?? "The sign-in didn't work."}` : "",
    }
  })
  useEffect(() => {
    if (query.has("signed_in") || query.has("error")) setQuery({}, { replace: true })
  }, [query, setQuery])
  return ending
}

export function McpPage() {
  const client = useQueryClient()
  const ending = useEnding()
  const list = useQuery(mcpServers)
  const [removing, setRemoving] = useState<McpServer | null>(null)
  const [signingIn, setSigningIn] = useState("")
  const { problem, run } = useAction()
  const reload = () => client.invalidateQueries({ queryKey: mcpServers.queryKey })

  async function signIn(name: string) {
    setSigningIn(name)
    const going = await run(async () => {
      const { signin_url } = await api<{ signin_url: string }>("POST", `/me/mcp-servers/${segment(name)}/signin`, { body: { return_to: HERE } })
      goTo(signin_url)
    })
    if (!going) setSigningIn("")
  }

  return (
    <Page title="MCP servers" intro="Tools from other services, such as Notion or Linear. The sign-in stays on the server and never reaches a sandbox. Every cloud session of yours can use the tools, and with the permission mode on auto nothing asks before a call.">
      {(ending.ok || ending.problem) && <div><DoneNote>{ending.ok}</DoneNote><ErrorNote>{ending.problem}</ErrorNote></div>}
      <section aria-label="Connected servers">
        {list.error && <ErrorNote>{sentence(list.error)}</ErrorNote>}
        {list.isPending && <RowsWaiting rows={2} lines={["sm", "sm", "sm"]} />}
        {list.data?.length === 0 && <p className="text-muted-foreground">No servers connected yet.</p>}
        <ErrorNote className="mb-3">{problem}</ErrorNote>
        {Boolean(list.data?.length) && (
          <ul className="divide-y overflow-hidden rounded-xl border bg-card [&>li]:px-4">
            {list.data?.map((server) => (
              <li key={server.name} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0 text-sm [overflow-wrap:anywhere]">
                  <p className="font-medium">{server.name}</p>
                  <p className="text-muted-foreground">{server.url}</p>
                  <p className={server.status === "ready" ? "text-good" : "text-warn"}>
                    {server.status === "ready" ? "Ready" : "Sign-in needed"}<span className="text-muted-foreground">. {KIND[server.auth]}.</span>
                  </p>
                </div>
                <div className="flex gap-2">
                  {server.status === "signin_needed" && (
                    <Button size="sm" aria-label={`Sign in again to ${server.name}`} busy={signingIn === server.name} disabled={signingIn !== ""} onClick={() => void signIn(server.name)}>
                      Sign in again
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" aria-label={`Remove ${server.name}`} onClick={() => setRemoving(server)}>Remove</Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      {!list.isPending && <AddServer existing={list.data ?? []} onAdded={reload} />}
      {removing && (
        <Confirm title={`Remove ${removing.name}?`} action="Remove server" onClose={() => setRemoving(null)} onConfirm={async () => {
          await api("DELETE", `/me/mcp-servers/${segment(removing.name)}`)
          await reload()
        }}>
          Its sign-in is deleted from the server, and running sessions lose its tools.
        </Confirm>
      )}
    </Page>
  )
}

function AddServer({ existing, onAdded }: { existing: McpServer[]; onAdded: () => Promise<void> }) {
  const [name, setName] = useState("")
  const [url, setUrl] = useState("")
  const [auth, setAuth] = useState<McpServer["auth"]>("oauth")
  const [header, setHeader] = useState("Authorization: Bearer {key}")
  const [done, setDone] = useState("")
  const secret = useSecret()
  const { busy, problem, run } = useAction()
  const replaces = existing.some((server) => server.name === name.trim())

  async function add() {
    const key = secret.take()
    setDone("")
    await run(async () => {
      const reply = await api<McpServer & { signin_url?: string }>("PUT", `/me/mcp-servers/${segment(name.trim())}`, {
        body: { url: url.trim(), auth, ...(auth === "key" ? { header: header.trim(), key } : {}), ...(auth === "oauth" ? { return_to: HERE } : {}) },
      })
      if (reply.signin_url) {
        goTo(reply.signin_url)
        return
      }
      await onAdded()
      setDone(`Added ${reply.name}${reply.auth === "none" ? ", which needs no sign-in" : ""}. Cloud sessions can use its tools.`)
      setName("")
      setUrl("")
    })
  }

  return (
    <form noValidate aria-label="Add a server" className="grid max-w-xl gap-4" onSubmit={(e) => {
      e.preventDefault()
      void add()
    }}>
      <h2 className="text-sm font-semibold">Add a server</h2>
      <FormField label="Name" help={replaces ? "This replaces the server that has this name, and its sign-in." : "Lower case letters, digits, - and _."}>
        {(ids) => <Input {...ids} required maxLength={40} value={name} autoCapitalize="off" autoComplete="off" spellCheck={false} onChange={(e) => setName(e.target.value.toLowerCase())} />}
      </FormField>
      <FormField label="Address">
        {(ids) => <Input {...ids} type="text" inputMode="url" autoCapitalize="off" autoComplete="off" spellCheck={false} required maxLength={500} value={url} placeholder="https://mcp.example.com/mcp" onChange={(e) => setUrl(e.target.value)} />}
      </FormField>
      <FormField label="How you sign in">
        {(ids) => (
          <Choice {...ids} value={auth} options={SIGN_INS} onChange={(one) => {
            setAuth(one)
            secret.take()
          }} />
        )}
      </FormField>
      {auth === "key" && (
        <>
          <FormField label="Header" help="{key} is where the key goes.">
            {(ids) => <Input {...ids} required value={header} spellCheck={false} className="font-mono" onChange={(e) => setHeader(e.target.value)} />}
          </FormField>
          <SecretInput label="Key" secret={secret} />
        </>
      )}
      <ErrorNote>{problem}</ErrorNote>
      <DoneNote>{done}</DoneNote>
      <div>
        <Button type="submit" busy={busy} disabled={!name.trim() || !url.trim() || (auth === "key" && (!header.trim() || !secret.value.trim()))}>
          {auth === "oauth" ? "Add and sign in" : replaces ? "Replace server" : "Add server"}
        </Button>
      </div>
    </form>
  )
}
