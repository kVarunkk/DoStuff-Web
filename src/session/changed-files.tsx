import { useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query"
import { ChevronRight, RefreshCw, X } from "lucide-react"
import { useState } from "react"
import { Diff } from "@/components/diff"
import { Button } from "@/components/ui/button"
import { ErrorNote } from "@/components/ui/notes"
import { Bone, RowsWaiting, Waiting } from "@/components/ui/skeleton"
import { ApiError, sentence } from "@/lib/api"
import { fileDiff } from "@/lib/queries"
import { cn } from "@/lib/cn"
import { age, fileName } from "@/lib/text"
import type { ChangedFile, FileDiff, Workspace } from "@/lib/types"

/** Read only, one file's diff at a time (REQ-25). */
export function ChangedFiles({ id, files, onClose }: { id: string; files: UseQueryResult<Workspace>; onClose: () => void }) {
  const client = useQueryClient()
  const [open, setOpen] = useState<string | null>(null)
  const nothingYet = files.error instanceof ApiError && files.error.code === "workspace_unavailable"
  const space = nothingYet ? undefined : files.data
  return (
    <section aria-label="Changed files" className="relative min-w-0 flex-1 overflow-y-auto bg-sidebar [scrollbar-gutter:stable] px-4 py-3 lg:max-w-[52%] lg:border-l">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold">Changed files</h2>
        <div className="flex gap-1">
        <Button size="small" look="quiet" aria-busy={files.isFetching} disabled={files.isFetching} onClick={() => void client.invalidateQueries({ queryKey: ["workspace", id] })}>
          <RefreshCw aria-hidden className={cn("size-4", files.isFetching && "motion-safe:animate-spin")} />Refresh
        </Button>
        <Button size="icon" look="quiet" aria-label="Back to the conversation" onClick={onClose}><X aria-hidden className="size-4" /></Button>
        </div>
      </div>
      {nothingYet && <p className="mt-3 text-sm text-muted">No changes yet. They show up here after a turn that changes a file.</p>}
      {files.error && !nothingYet && <ErrorNote className="mt-3">{sentence(files.error)}</ErrorNote>}
      {files.isPending && <><div aria-hidden className="mt-1 flex h-5 items-center"><Bone className="w-3/5" /></div><RowsWaiting className="mt-3" rows={4} lines={["small"]} row="py-2.5" action={false} /></>}
      {space && (
        <>
          <p className="mt-1 text-sm text-muted">
            Compared with {space.base}, as of {age(space.as_of)}.
            {space.source === "branch" && " Only what was pushed is shown."}
            {!space.pushed && " Not all of it is pushed yet."}
          </p>
          {space.files.length === 0 && <p className="mt-3 text-sm">No file differs from {space.base}.</p>}
          <ul className="mt-3 divide-y overflow-hidden rounded-xl border bg-raised ">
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
    <button type="button" aria-expanded={open} onClick={onToggle} className="flex w-full items-center gap-x-2.5 px-3 py-2.5 text-left hover:bg-surface">
      <ChevronRight aria-hidden className={cn("size-3.5 shrink-0 text-muted transition-transform", open && "rotate-90")} />
      <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3 gap-y-0.5">
      <span className="min-w-0 font-mono text-xs [overflow-wrap:anywhere]">
        {file.old_path && `${fileName(file.old_path)} renamed to `}{fileName(file.path)}
      </span>
      <span className="text-xs text-muted">{fileName(file.status)}{file.uncommitted && ", not committed"}{file.binary && ", binary"}</span>
      </span>
      {!file.binary && (
        <span className="shrink-0 font-mono text-xs">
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
  if (diff.error) return <ErrorNote className="mx-3 mb-3">{sentence(diff.error)}</ErrorNote>
  if (!diff.data) return <Waiting className="mx-3 mb-3 grid gap-2 rounded-lg border p-3"><Bone className="w-1/3" /><Bone className="w-3/5" /><Bone className="w-1/2" /></Waiting>
  const note = noteOn(diff.data)
  return (
    <div className="px-3 pb-3">
      {note ? <p className="text-sm text-muted">{note}</p> : <Diff text={diff.data.diff} label={`Diff of ${fileName(file.path)}`} />}
    </div>
  )
}
