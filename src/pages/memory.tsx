import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { Page } from "@/components/page"
import { LongText } from "@/components/long-text"
import { Button } from "@/components/ui/button"
import { Confirm } from "@/components/ui/confirm"
import { Field, Input, Select } from "@/components/ui/field"
import { ErrorNote } from "@/components/ui/notes"
import { BoneLine, FieldBone, RowsWaiting } from "@/components/ui/skeleton"
import { api, segment, sentence } from "@/lib/api"
import { memory } from "@/lib/queries"
import { day, oneLine, printable } from "@/lib/text"
import type { Episode, Fact, Memory } from "@/lib/types"
import { origin, pick, reposIn } from "./memory-filter"

type Doomed = { name: string; remove: () => Promise<void> }

export function MemoryPage() {
  const client = useQueryClient()
  const all = useQuery(memory)
  const [repo, setRepo] = useState("")
  const [search, setSearch] = useState("")
  const [doomed, setDoomed] = useState<Doomed | null>(null)
  const shown = all.data && pick(all.data, repo, search)
  const empty = (all.data?.facts.length ?? 0) + (all.data?.episodes.length ?? 0) === 0
  return (
    <Page title="Memory" intro="What cloud sessions have remembered. Later sessions read it, so delete what is wrong or what you don't recognise.">
      {all.error && <ErrorNote>{sentence(all.error)}</ErrorNote>}
      {all.isPending && (
        <>
          <div aria-hidden className="grid gap-4 sm:grid-cols-2"><FieldBone /><FieldBone /></div>
          <div><BoneLine size="sm" className="w-20" /><RowsWaiting className="mt-2" lines={["base", "sm", "sm"]} /></div>
        </>
      )}
      {all.data && empty && <p>Nothing is remembered yet. Sessions save facts and events here as they work.</p>}
      {shown && !empty && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Repository">
              {(ids) => (
                <Select {...ids} value={repo} onChange={(e) => setRepo(e.target.value)}>
                  <option value="">All repositories</option>
                  {reposIn(all.data as Memory).map((one) => <option key={one} value={one}>{one}</option>)}
                </Select>
              )}
            </Field>
            <Field label="Search">{(ids) => <Input {...ids} type="search" value={search} onChange={(e) => setSearch(e.target.value)} />}</Field>
          </div>
          <section aria-labelledby="facts">
            <h2 id="facts" className="text-sm font-semibold">Facts ({shown.facts.length})</h2>
            {shown.facts.length === 0 && <p className="mt-2 text-sm text-muted">None match.</p>}
            <ul className="mt-2 divide-y overflow-hidden rounded-xl border bg-raised [&>li]:px-4 empty:hidden">
              {shown.facts.map((fact) => (
                <FactRow key={`${fact.scope} ${fact.repo} ${fact.key}`} fact={fact} onDelete={() => setDoomed({
                  name: oneLine(fact.key),
                  remove: () => api("DELETE", "/memory/facts", { query: { key: fact.key, scope: fact.scope, repo: fact.repo ?? undefined } }),
                })} />
              ))}
            </ul>
          </section>
          <section aria-labelledby="episodes">
            <h2 id="episodes" className="text-sm font-semibold">Events ({shown.episodes.length})</h2>
            {shown.episodes.length === 0 && <p className="mt-2 text-sm text-muted">None match.</p>}
            <ul className="mt-2 divide-y overflow-hidden rounded-xl border bg-raised [&>li]:px-4 empty:hidden">
              {shown.episodes.map((episode) => (
                <EpisodeRow key={episode.id} episode={episode} onDelete={() => setDoomed({
                  name: oneLine(episode.anchor_event).slice(0, 80),
                  remove: () => api("DELETE", `/memory/episodes/${segment(episode.id)}`),
                })} />
              ))}
            </ul>
          </section>
        </>
      )}
      {doomed && (
        <Confirm title="Delete this memory?" action="Delete memory" onClose={() => setDoomed(null)} onConfirm={async () => {
          await doomed.remove()
          await client.invalidateQueries({ queryKey: memory.queryKey })
        }}>
          “{doomed.name}” is forgotten, and later sessions won't know it.
        </Confirm>
      )}
    </Page>
  )
}

function FactRow({ fact, onDelete }: { fact: Fact; onDelete: () => void }) {
  const from = origin(fact)
  return (
    <li className="flex items-start justify-between gap-3 py-3">
      <div className="min-w-0">
        <p className="font-medium [overflow-wrap:anywhere]">{oneLine(fact.key)}</p>
        <LongText text={printable(fact.value)} className="[&_pre]:font-sans [&_pre]:text-sm" />
        <p className="mt-1 text-sm text-muted [overflow-wrap:anywhere]">
          {fact.scope === "user" ? "Used in every repository" : `Used in ${oneLine(fact.repo)}`}, {day(fact.updated_at_epoch)}
        </p>
        {from && <p className="mt-0.5 text-sm text-warn [overflow-wrap:anywhere]">{from}</p>}
      </div>
      <Button size="small" look="quiet" aria-label={`Delete the fact ${oneLine(fact.key)}`} onClick={onDelete}>Delete</Button>
    </li>
  )
}

function EpisodeRow({ episode, onDelete }: { episode: Episode; onDelete: () => void }) {
  const event = oneLine(episode.anchor_event)
  return (
    <li className="flex items-start justify-between gap-3 py-3">
      <div className="min-w-0">
        <p className="text-sm [overflow-wrap:anywhere]">{event}</p>
        <p className="mt-1 text-sm text-muted [overflow-wrap:anywhere]">{oneLine(episode.event_type)} in {oneLine(episode.repo)}, {day(episode.created_at_epoch)}</p>
      </div>
      <Button size="small" look="quiet" aria-label={`Delete the event ${event.slice(0, 80)}`} onClick={onDelete}>Delete</Button>
    </li>
  )
}
