import { render, screen } from "@testing-library/react"
import { expect, it } from "vitest"
import { DoneNote, ErrorNote } from "./notes"

it.each([["alert", ErrorNote], ["status", DoneNote]] as const)("an empty %s takes no room", (role, Note) => {
  const { rerender } = render(<Note className="mt-3">{""}</Note>)
  expect(screen.getByRole(role)).toHaveClass("hidden")
  expect(screen.getByRole(role)).not.toHaveClass("flex")
  rerender(<Note className="mt-3">Something</Note>)
  expect(screen.getByRole(role)).toHaveClass("flex")
  expect(screen.getByRole(role)).not.toHaveClass("hidden")
})
