import { expect, it } from "vitest"
import { cost, duration, fileName, oneLine, printable, safeHref, textOf } from "./text"

it("takes out terminal codes and text that reorders", () => {
  expect(printable("\u001b[31mred\u001b[0m\r\nnext\u0007\u001b]8;;https://x\u0007link")).toBe("red\nnextlink")
  expect(oneLine("a\n  b‮c")).toBe("a bc")
  expect(fileName("a‮b\nc")).toBe("a?b?c")
})
it("allows only links that can't run", () => {
  expect(safeHref("https://example.com/a")).toBe("https://example.com/a")
  for (const bad of ["javascript:alert(1)", " JaVaScRiPt:alert(1)", "data:text/html,x", "vbscript:x", "/relative", null]) {
    expect(safeHref(bad)).toBeUndefined()
  }
})
it("says when the server cut something", () => {
  expect(textOf({ truncated: true, size: 99, preview: "start" })).toBe("start\n… (cut by the server: 99 bytes)")
})
it("formats", () => {
  expect([duration(5.4), duration(65), duration(3700)]).toEqual(["5s", "1m 5s", "1h 1m"])
  expect([cost(0.004), cost(1.5)]).toEqual(["under $0.01", "$1.50"])
})
