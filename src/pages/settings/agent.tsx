import { useQueries, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { Page } from "@/components/page"
import { Button } from "@/components/ui/button"
import { Field, Input, Select, Textarea } from "@/components/ui/field"
import { DoneNote, ErrorNote } from "@/components/ui/notes"
import { FieldBone, Waiting } from "@/components/ui/skeleton"
import { useAction } from "@/lib/action"
import { api, sentence } from "@/lib/api"
import { agentSettings, modelKeys } from "@/lib/queries"
import type { AgentSettings, PermissionMode } from "@/lib/types"

const MODES: Record<PermissionMode, { name: string; means: string }> = {
  auto: { name: "Auto", means: "The agent never asks. What isn't safe to do without you, it refuses to do." },
  ask: { name: "Ask", means: "The agent asks before anything that changes something, and waits for your answer." },
  allowlist: { name: "Allow list", means: "What matches the allow list goes ahead. For the rest the agent asks." },
  plan: { name: "Plan", means: "The agent only reads, and tells you what it would do." },
}

export function AgentPage() {
  const [settings, keys] = useQueries({ queries: [{ ...agentSettings, refetchOnWindowFocus: false }, modelKeys] })
  const error = settings.error ?? keys.error
  return (
    <Page title="Agent" intro="How cloud sessions work. Sandboxes that are running keep what they started with.">
      {error && <ErrorNote>{sentence(error)}</ErrorNote>}
      {!error && !(settings.data && keys.data) && <FormWaiting />}
      {settings.data && keys.data && <SettingsForm saved={settings.data} providers={keys.data.providers} withKey={keys.data.keys.map((key) => key.provider)} />}
    </Page>
  )
}

function FormWaiting() {
  return (
    <Waiting className="grid max-w-xl gap-6">
      <div className="grid gap-4 sm:grid-cols-[1fr_2fr] sm:items-start"><FieldBone /><FieldBone help /></div>
      <FieldBone help />
      <FieldBone box="h-34" help />
      <FieldBone help />
    </Waiting>
  )
}

function SettingsForm({ saved, providers, withKey }: { saved: AgentSettings; providers: string[]; withKey: string[] }) {
  const client = useQueryClient()
  const [firstProvider = "", ...rest] = (saved.model ?? "").split("/")
  const [provider, setProvider] = useState(firstProvider || withKey[0] || providers[0] || "")
  const [name, setName] = useState(rest.join("/"))
  const [mode, setMode] = useState(saved.permission_mode)
  const [allow, setAllow] = useState(saved.allow.join("\n"))
  const [turns, setTurns] = useState(saved.max_turns?.toString() ?? "")
  const [done, setDone] = useState("")
  const { busy, problem, run } = useAction()

  async function save() {
    setDone("")
    // The server replaces all four: a field left out would go back to its default
    const body: AgentSettings = {
      model: name.trim() ? `${provider}/${name.trim()}` : null,
      permission_mode: mode,
      allow: allow.split("\n").map((line) => line.trim()).filter(Boolean),
      max_turns: turns ? Number(turns) : null,
    }
    if (await run(async () => client.setQueryData(agentSettings.queryKey, await api<AgentSettings>("PUT", "/me/settings", { body })))) {
      setDone("Saved. New sessions use it.")
    }
  }

  return (
    <form className="grid max-w-xl gap-6" onSubmit={(e) => {
      e.preventDefault()
      void save()
    }}>
      <div className="grid gap-4 sm:grid-cols-[1fr_2fr] sm:items-start">
        <Field label="Provider">
          {(ids) => (
            <Select {...ids} value={provider} onChange={(e) => setProvider(e.target.value)}>
              {providers.map((one) => <option key={one} value={one}>{one}{withKey.includes(one) ? "" : " (no key yet)"}</option>)}
            </Select>
          )}
        </Field>
        <Field label="Model" help="The name the provider uses. A session can't start without one.">
          {(ids) => <Input {...ids} value={name} maxLength={180} autoCapitalize="off" autoComplete="off" spellCheck={false} onChange={(e) => setName(e.target.value)} />}
        </Field>
      </div>
      <Field label="When the agent wants to do something" help={<span className="block min-h-10 lg:min-h-5">{MODES[mode].means}</span>}>
        {(ids) => (
          <Select {...ids} value={mode} onChange={(e) => setMode(e.target.value as PermissionMode)}>
            {(Object.keys(MODES) as PermissionMode[]).map((one) => <option key={one} value={one}>{MODES[one].name}</option>)}
          </Select>
        )}
      </Field>
      <Field label="Allow list" help="One pattern a line. What matches goes ahead without asking.">
        {(ids) => <Textarea {...ids} rows={5} value={allow} spellCheck={false} className="font-mono" onChange={(e) => setAllow(e.target.value)} />}
      </Field>
      <Field label="Most steps in one turn" help="Empty: the agent's own limit.">
        {(ids) => <Input {...ids} type="number" min={1} max={10_000} value={turns} className="max-w-40" onChange={(e) => setTurns(e.target.value)} />}
      </Field>
      <ErrorNote>{problem}</ErrorNote>
      <DoneNote>{done}</DoneNote>
      <div><Button type="submit" look="primary" busy={busy}>Save settings</Button></div>
    </form>
  )
}
