import { render } from "@testing-library/react"
import { createMemoryRouter } from "react-router"
import { App, routes } from "@/app"

/** The whole app at an address, as a browser opens it. */
export function open(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  return { router, ...render(<App router={router} />) }
}
