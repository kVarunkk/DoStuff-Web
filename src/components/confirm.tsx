import { useState, type ReactNode } from "react"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { sentence } from "@/lib/api"
import { useAuthProblem } from "@/lib/auth"
import { ErrorNote } from "./notes"

/** Asks before something that can't be undone. */
export function Confirm({ title, children, action, onConfirm, onClose }: {
  title: string
  children: ReactNode
  action: string
  onConfirm: () => Promise<unknown>
  onClose: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState("")
  const report = useAuthProblem()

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
    <AlertDialog open onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent className="max-w-[calc(100vw-2rem)]! sm:max-w-md!">
        <AlertDialogHeader className="place-items-start text-left">
          <AlertDialogTitle className="[overflow-wrap:anywhere]">{title}</AlertDialogTitle>
          <AlertDialogDescription render={<div />} className="text-wrap [overflow-wrap:anywhere]">{children}</AlertDialogDescription>
        </AlertDialogHeader>
        <ErrorNote>{problem}</ErrorNote>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep it</AlertDialogCancel>
          <AlertDialogAction variant="destructive" busy={busy} onClick={() => void confirm()}>{action}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
