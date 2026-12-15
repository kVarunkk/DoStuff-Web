// Being signed out while a page is open: the page stays, with what was typed in it, under a line that says so.
import { createContext, useCallback, useContext } from "react"
import { ApiError } from "./api"

export const AuthProblem = createContext<(code: string) => void>(() => {})

/** Tell the app about an error; it only acts on "signed out" ones. */
export function useAuthProblem(): (error: unknown) => void {
  const report = useContext(AuthProblem)
  return useCallback((error: unknown) => {
    if (error instanceof ApiError && error.needsSignIn) report(error.code)
  }, [report])
}
