import { useState } from "react"
import { sentence } from "./api"
import { useAuthProblem } from "./auth"

/** Something a button does: whether it is running, and why it failed. Not TanStack's `useMutation`: that keeps what was
 * sent in its cache, and some of what is sent here are keys (spec D2). */
export function useAction() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const report = useAuthProblem()

  async function run(work: () => Promise<unknown>): Promise<boolean> {
    setBusy(true)
    setError(null)
    try {
      await work()
      return true
    } catch (problem) {
      report(problem)
      setError(problem)
      return false
    } finally {
      setBusy(false)
    }
  }

  return { busy, error, problem: error === null ? "" : sentence(error), run, clear: () => setError(null) }
}
