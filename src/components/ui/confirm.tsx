import { useEffect, useRef, useState, type ReactNode } from "react"
import { sentence } from "@/lib/api"
import { useAuthProblem } from "@/lib/auth"
import { Button } from "./button"
import { ErrorNote } from "./notes"

/** Asks before something that can't be undone. The browser's own dialog: it traps focus, closes on Esc and needs no
 * injected styles, which the Content-Security-Policy wouldn't allow. */
export function Confirm({ title, children, action, onConfirm, onClose }: {
  title: string
  children: ReactNode
  action: string
  onConfirm: () => Promise<unknown>
  onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState("")
  const report = useAuthProblem()
  useEffect(() => dialog.current?.showModal(), [])

  async function confirm() {
    setBusy(true)
    try {
      await onConfirm()
      onClose()
    } catch (error) {
      report(error)
      setProblem(sentence(error))
      setBusy(false)
    }
  }

  return (
    <dialog ref={dialog} aria-labelledby="confirm-title" onClose={onClose}
      className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-2xl border bg-raised p-5 shadow-xl shadow-black/20 text-foreground">
      <h2 id="confirm-title" className="text-base font-semibold">{title}</h2>
      <div className="mt-2 text-sm text-muted [overflow-wrap:anywhere]">{children}</div>
      <ErrorNote className="mt-3">{problem}</ErrorNote>
      <div className="mt-5 flex justify-end gap-2">
        <Button onClick={onClose} autoFocus>Keep it</Button>
        <Button look="danger" busy={busy} onClick={confirm}>{action}</Button>
      </div>
    </dialog>
  )
}
