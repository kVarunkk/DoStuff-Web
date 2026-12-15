import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { FakeSocket } from "@/test/server"
import { watch, type Verdict } from "./stream"

let last = 0
let verdict: Verdict = "retry"
const states: string[] = []
const ended: string[] = []
const got: unknown[] = []
const start = () => watch("s1", {
  after: () => last,
  message: (message) => got.push(message),
  state: (state) => states.push(state),
  diagnose: async () => verdict,
  ended: (why) => ended.push(why),
})

beforeEach(() => {
  vi.useFakeTimers()
  FakeSocket.install()
  last = 0
  verdict = "retry"
  states.length = ended.length = got.length = 0
})
afterEach(() => vi.useRealTimers())
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms)

it("connects to its own site and goes on from the last message", async () => {
  start()
  expect(FakeSocket.last.url).toBe("ws://localhost:3000/api/sessions/s1/stream?after=0")
  FakeSocket.last.onopen?.()
  FakeSocket.last.send({ type: "status", n: 1 })
  last = 41
  void FakeSocket.last.onclose?.({ code: 1006 })
  await pass(1000)
  expect([FakeSocket.made.length, FakeSocket.last.after, states]).toEqual([2, 41, ["live", "reconnecting"]])
})

it("waits longer each time, up to 30 s, and starts over after a message", async () => {
  start()
  for (const wait of [1, 2, 4, 8, 16, 30, 30]) {
    const before = FakeSocket.made.length
    void FakeSocket.last.onclose?.({ code: 1006 })
    await pass(wait * 1000 - 1)
    expect(FakeSocket.made.length).toBe(before)
    await pass(1)
    expect(FakeSocket.made.length).toBe(before + 1)
  }
  FakeSocket.last.onopen?.()
  FakeSocket.last.send({ type: "status", n: 1 })
  void FakeSocket.last.onclose?.({ code: 1006 })
  await pass(1000)
  expect(FakeSocket.made).toHaveLength(9)
})

it("reconnects at once when it was too slow", () => {
  start()
  FakeSocket.last.onopen?.()
  void FakeSocket.last.onclose?.({ code: 4008 })
  expect(FakeSocket.made).toHaveLength(2)
})

it.each([["signed_out", 4001, true], ["gone", 4001, true], ["gone", 1006, false]] as const)(
  "stops when the API says %s (close %i)", async (why, code, opened) => {
    verdict = why
    start()
    if (opened) FakeSocket.last.onopen?.()
    void FakeSocket.last.onclose?.({ code })
    await pass(60_000)
    expect([ended, FakeSocket.made.length]).toEqual([[why], 1])
  })

it("doesn't wait when the network comes back", async () => {
  start()
  void FakeSocket.last.onclose?.({ code: 1006 })
  await pass(10)
  window.dispatchEvent(new Event("online"))
  expect(FakeSocket.made).toHaveLength(2)
  await pass(5000)
  expect(FakeSocket.made).toHaveLength(2)
})

it("is over once the page is left", async () => {
  const stop = start()
  stop()
  expect(FakeSocket.last.closed).toBe(true)
  void FakeSocket.last.onclose?.({ code: 1000 })
  FakeSocket.last.send({ type: "status", n: 1 })
  await pass(60_000)
  expect([FakeSocket.made.length, got]).toEqual([1, []])
})

it("ignores frames that aren't messages", () => {
  start()
  FakeSocket.last.onmessage?.({ data: "not json" })
  FakeSocket.last.onmessage?.({ data: "7" })
  expect(got).toEqual([])
})
