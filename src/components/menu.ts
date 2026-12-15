import { createContext, useContext } from "react"

/** Opens the sidebar where it is a drawer (below `lg`). */
export const OpenMenu = createContext<() => void>(() => {})
export const useOpenMenu = () => useContext(OpenMenu)
