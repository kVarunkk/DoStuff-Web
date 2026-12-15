import { useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query"
import { RefreshCw } from "lucide-react"
import { useState } from "react"
import { Diff } from "@/components/diff"
import { Button } from "@/components/ui/button"
import { ErrorNote, Loading } from "@/components/ui/notes"
import { ApiError, sentence } from "@/lib/api"
import { fileDiff } from "@/lib/queries"
import { age, fileName } from "@/lib/text"
import type { ChangedFile, FileDiff, Workspace } from "@/lib/types"

/** Read only, one file's diff at a time (REQ-25). */
export function ChangedFiles({ id, files }: { id: string; files: UseQueryResult<Workspace> }) {
  const client = useQueryClient()
  const [open, setOpen] = useState<string | null>(null)
  const nothingYet = files.error instanceof ApiError && files.error.code === "workspace_unavailable"
  const space = nothingYet ? undefined : files.data
  return (
    <section aria-label="Changed files" className="relative min-w-0 flex-1 overflow-y-auto px-4 py-4 lg:border-l">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold">Changed files</h2>
        <Button size="small" disabled={files.isFetching} onClick={() => void client.invalidateQueries({ queryKey: ["workspace", id] })}>
          <RefreshCw aria-hidden className="size-4" />{files.isFetching ? "Refreshing…" : "Refresh"}
        </Button>
      </div>
      {nothingYet && <p className="mt-3 text-sm text-muted">No changes yet. They show up here after a turn that changes a file.</p>}
      {files.error && !nothingYet && <ErrorNote className="mt-3">{sentence(files.error)}</ErrorNote>}
      {files.isPending && <Loading />}
      {space && (
        <>
          <p className="mt-1 text-sm text-muted">
            Compared with {space.base}, as of {age(space.as_of)}.
            {space.source === "branch" && " Only what was pushed is shown."}
            {!space.pushed && " Not all of it is pushed yet."}
          </p>
          {space.files.length === 0 && <p className="mt-3 text-sm">No file differs from {space.base}.</p>}
          <ul className="mt-3 divide-y border-y">
            {space.files.map((file) => (
              <li key={file.path}>
                <FileRow file={file} open={open === file.path} onToggle={() => setOpen(open === file.path ? null : file.path)} />
                {open === file.path && <OneDiff id={id} file={file} />}
              </li>
            ))}
          </ul>
          {space.truncated.files && (
            <p className="mt-3 text-sm text-muted">GitHub lists at most {space.files.length} files of a change. There are more on the branch.</p>
          )}
        </>
      )}
    </section>
  )
}

function FileRow({ file, open, onToggle }: { file: ChangedFile; open: boolean; onToggle: () => void }) {
  return (
    <button type="button" aria-expanded={open} onClick={onToggle} className="flex w-full flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2 text-left hover:bg-surface">
      <span className="min-w-0 font-mono text-[0.8125rem] [overflow-wrap:anywhere]">
        {file.old_path && `${fileName(file.old_path)} renamed to `}{fileName(file.path)}
      </span>
      <span className="text-sm text-muted">{fileName(file.status)}{file.uncommitted && ", not committed"}{file.binary && ", binary"}</span>
      {!file.binary && (
        <span className="ml-auto font-mono text-[0.8125rem]">
          <span className="text-good">+{file.additions}</span> <span className="text-bad">-{file.deletions}</span>
        </span>
      )}
    </button>
  )
}

function noteOn(diff: FileDiff): string {
  if (diff.binary || diff.reason === "binary") return "A binary file: there is no text to compare."
  if (diff.reason === "too_large") return "This change is too large for GitHub to show. Look at it on the branch."
  if (diff.reason === "no_content_change") return "Only its name or its mode changed."
  return diff.diff ? "" : "Nothing to show for this file."
}

function OneDiff({ id, file }: { id: string; file: ChangedFile }) {
  const diff = useQuery(fileDiff(id, file.path))
  if (diff.error) return <ErrorNote className="mb-3">{sentence(diff.error)}</ErrorNote>
  if (!diff.data) return <Loading />
  const note = noteOn(diff.data)
  return (
    <div className="pb-3">
      {note ? <p className="text-sm text-muted">{note}</p> : <Diff text={diff.data.diff} label={`Diff of ${fileName(file.path)}`} />}
    </div>
  )
}
