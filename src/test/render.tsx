import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { createMemoryRouter } from "react-router"
import { App, routes } from "@/app"

/** The whole app at an address, as a browser opens it. */
export function open(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  return { router, ...render(<App router={router} />) }
}

/** Picks from one of our selects, as a user does. */
export async function choose(select: HTMLElement, name: string) {
  await userEvent.click(select)
  await userEvent.click(await screen.findByRole("option", { name }))
}
