import { useQuery } from "@tanstack/react-query"
import { useId } from "react"
import { repos } from "@/lib/queries"
import { sentence } from "@/lib/api"
import type { Repo } from "@/lib/types"
import { Field, Input } from "./ui/field"
import { ErrorNote } from "./ui/notes"

/** Type to search, or pick: the browser's own list, which works with a keyboard and on a phone. */
export function RepoPicker({ value, onChange, help }: { value: string; onChange: (name: string, repo: Repo | undefined) => void; help?: string }) {
  const list = useQuery(repos)
  const listId = useId()
  const all = list.data?.installations.flatMap((installation) => installation.repos) ?? []
  return (
    <>
      <Field label="Repository" help={help}>
        {(ids) => (
          <Input {...ids} list={listId} required value={value} placeholder={list.isPending ? "Loading your repositories…" : "owner/name"}
            autoComplete="off" autoCapitalize="off" spellCheck={false}
            onChange={(e) => onChange(e.target.value, all.find((repo) => repo.full_name.toLowerCase() === e.target.value.trim().toLowerCase()))} />
        )}
      </Field>
      <datalist id={listId}>{all.map((repo) => <option key={repo.full_name} value={repo.full_name} />)}</datalist>
      {list.error && <ErrorNote>{sentence(list.error)}</ErrorNote>}
    </>
  )
}
