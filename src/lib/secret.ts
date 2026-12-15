import { useState } from "react"

export type Secret = {
  value: string
  setValue: (value: string) => void
  /** The key, which is gone from the page by the time it is sent, whether that works or not. */
  take: () => string
}

/** A key on its way to the server: in the input and in the one request, nowhere else (spec D2). */
export function useSecret(): Secret {
  const [value, setValue] = useState("")
  return {
    value,
    setValue,
    take: () => {
      setValue("")
      return value.trim()
    },
  }
}
