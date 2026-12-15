import type { KeyboardEvent } from "react"

/** Whether this key press sends what was typed. With a keyboard Enter sends and Shift+Enter makes a line; on a touch
 * screen Enter makes a line, because there is a button right there. Ctrl+Enter always sends. */
export function sends(e: KeyboardEvent): boolean {
  if (e.key !== "Enter" || e.nativeEvent.isComposing) return false
  if (e.ctrlKey || e.metaKey) return true
  return !e.shiftKey && !touch()
}

export const touch = (): boolean => typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches
