/* eslint-disable no-control-regex */
// Everything shown comes from an agent working on a repository we don't trust (spec D4). React writes it as text, so it
// can't become HTML; these take out what could still mislead: terminal codes and characters that reorder text.

const ANSI = /\u001b(?:\[[0-?]*[ -/]*[@-~]|\][^\u0007\u001b]*(?:\u0007|\u001b\\)?|[@-Z\\-_])/g
const CONTROL = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g
const REORDERING = /[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g

/** Text of several lines, without terminal codes. */
export function printable(value: unknown): string {
  return String(value ?? "").replace(/\r\n/g, "\n").replace(ANSI, "").replace(CONTROL, "")
}

/** One line that reads in the order it was written. */
export function oneLine(value: unknown): string {
  return printable(value).replace(REORDERING, "").split(/\s+/).filter(Boolean).join(" ")
}

/** A file name: odd characters are replaced, not dropped, so `a<RLO>b` doesn't show as `ab`, a real file's name. */
export function fileName(value: unknown): string {
  return String(value ?? "").replace(REORDERING, "?").replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, "?")
}

/** An event's data as text; the server replaces one over its size limit with a marker and the beginning. */
export function textOf(data: unknown): string {
  if (typeof data === "string") return data
  const marker = fields(data)
  if (marker.truncated) return `${String(marker.preview ?? "")}\n… (cut by the server: ${String(marker.size ?? "?")} bytes)`
  return JSON.stringify(data) ?? ""
}

export function fields(data: unknown): Record<string, unknown> {
  return typeof data === "object" && data !== null && !Array.isArray(data) ? (data as Record<string, unknown>) : {}
}

/** The address if it may be a link: http(s) or mailto, nothing that can run. */
export function safeHref(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined
  try {
    const url = new URL(value)
    return ["http:", "https:", "mailto:"].includes(url.protocol) ? url.href : undefined
  } catch {
    return undefined
  }
}

export function duration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds))
  if (s < 60) return `${s}s`
  if (s < 3600) return `${Math.floor(s / 60)}m ${s % 60}s`
  return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`
}

export function cost(usd: number): string {
  return usd > 0 && usd < 0.01 ? "under $0.01" : `$${usd.toFixed(2)}`
}

export function count(n: number): string {
  if (n < 1000) return String(n)
  return n < 1_000_000 ? `${(n / 1000).toFixed(n < 10_000 ? 1 : 0)}k` : `${(n / 1_000_000).toFixed(1)}M`
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`
}

export function age(iso: string, now = Date.now()): string {
  const seconds = (now - Date.parse(iso)) / 1000
  if (!Number.isFinite(seconds)) return ""
  if (seconds < 60) return "just now"
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`
  if (seconds < 86_400) return `${Math.floor(seconds / 3600)} h ago`
  if (seconds < 30 * 86_400) return `${plural(Math.floor(seconds / 86_400), "day")} ago`
  return day(iso)
}

export function day(value: string | number): string {
  const date = new Date(typeof value === "number" ? value * 1000 : value)
  return Number.isNaN(date.getTime()) || value === 0
    ? "no date"
    : date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" })
}
