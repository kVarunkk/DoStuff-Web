import { useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { FormField } from "@/components/form"
import { Checkbox } from "@/components/ui/checkbox"
import { FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { ErrorNote } from "@/components/notes"
import { useAction } from "@/lib/action"
import { api, segment } from "@/lib/api"
import { session as sessionQuery } from "@/lib/queries"
import { oneLine } from "@/lib/text"
import type { SessionDetail } from "@/lib/types"

/** Only ever because the user pressed the button (plan D18). */
export function PullRequestForm({ session, onClose }: { session: SessionDetail; onClose: () => void }) {
  const client = useQueryClient()
  const [title, setTitle] = useState(oneLine(session.title))
  const [body, setBody] = useState("")
  const [draft, setDraft] = useState(false)
  const { busy, problem, run } = useAction()

  const open = () => run(async () => {
    const made = await api<{ url: string }>("POST", `/sessions/${segment(session.id)}/pr`, { body: { title: title.trim(), body, draft } })
    client.setQueryData(sessionQuery(session.id).queryKey, (old) => old && { ...old, pr_url: made.url })
    onClose()
  })

  return (
    <form noValidate aria-label="Open a pull request" className="mt-3 grid max-w-2xl gap-3 border-t pt-3" onSubmit={(e) => {
      e.preventDefault()
      void open()
    }}>
      <p className="text-sm text-muted-foreground">From {session.branch} into {session.base_branch}, in your name.</p>
      <FormField label="Title">
        {(ids) => <Input {...ids} required autoFocus maxLength={256} value={title} onChange={(e) => setTitle(e.target.value)} />}
      </FormField>
      <FormField label="Description (optional)">
        {(ids) => <Textarea {...ids} rows={3} maxLength={60_000} value={body} onChange={(e) => setBody(e.target.value)} />}
      </FormField>
      <FieldLabel className="font-normal"><Checkbox checked={draft} onCheckedChange={setDraft} />Open it as a draft</FieldLabel>
      <ErrorNote>{problem}</ErrorNote>
      <div className="flex gap-2">
        <Button type="submit" busy={busy} disabled={!title.trim()}>Open pull request</Button>
        <Button variant="outline" onClick={onClose}>Not now</Button>
      </div>
    </form>
  )
}
