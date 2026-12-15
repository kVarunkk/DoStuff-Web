// The only place that calls the server. The session is an HttpOnly cookie: no code here ever sees a token (spec D2).
import { oneLine } from "./text"

export class ApiError extends Error {
  readonly status: number // 0: no reply at all
  readonly code: string
  readonly serverMessage: string
  readonly extra: Record<string, unknown>

  constructor(status: number, code: string, serverMessage = "", extra: Record<string, unknown> = {}) {
    super(serverMessage || code)
    this.name = "ApiError"
    this.status = status
    this.code = code
    this.serverMessage = serverMessage
    this.extra = extra
  }

  /** Signed out, or GitHub access lost: nothing works until the user signs in again. */
  get needsSignIn(): boolean {
    return this.status === 401 && ["unauthorized", "github_reauth_required"].includes(this.code)
  }
}

// Sentences for codes the server sends without one, or with one that names a CLI command or an API call.
const SENTENCES: Record<string, string> = {
  unreachable: "The server can't be reached. Check your connection and try again.",
  unauthorized: "You're signed out. Sign in again to go on.",
  github_reauth_required: "GitHub access was lost. Sign in again.",
  github_error: "GitHub failed to answer. Try again in a moment.",
  bad_origin: "The server refused this page's address. Open the app from its usual address.",
  not_found: "It isn't there any more, or it isn't yours.",
  missing_model: "Choose a model first.",
  app_not_installed: "The GitHub App isn't installed on this repository.",
  no_push_access: "You can't push to this repository, so a session can't work on it.",
  invalid_branch: "That isn't a branch name git accepts.",
  session_active: "Stop the session first.",
  no_running_turn: "No turn is running in this session.",
  already_answered: "That question was answered elsewhere.",
  registration_unsupported:
    "This server only accepts apps registered by hand, so signing in doesn't work. If it offers an API key, add it with the key option.",
}
export function sentence(error: unknown): string {
  if (!(error instanceof ApiError)) return "Something went wrong in this page. Reload it and try again."
  const known = SENTENCES[error.code]
  if (known) return known
  if (error.code === "invalid_request" && !error.serverMessage) return invalidRequest(error.extra.details)
  if (error.serverMessage) {
    return oneLine(error.serverMessage).replace("add it with --header", "add it with the key option")
  }
  return `The server couldn't do that (${oneLine(error.code)}).`
}

function invalidRequest(details: unknown): string {
  const problems = (Array.isArray(details) ? details : []).flatMap((item: { loc?: unknown; msg?: unknown }) => {
    const where = Array.isArray(item?.loc) ? item.loc.filter((part) => part !== "body" && part !== "query").join(" ") : ""
    const what = oneLine(item?.msg).replace(/^Value error, /, "")
    return what ? [where ? `${where}: ${what}` : what] : []
  })
  return problems.length ? `The server refused it. ${problems.join("; ")}.` : "The server refused it as invalid."
}

type Options = { body?: unknown; query?: Record<string, string | number | boolean | undefined>; signal?: AbortSignal }

export async function api<T = void>(method: string, path: string, options: Options = {}): Promise<T> {
  const query = new URLSearchParams()
  for (const [name, value] of Object.entries(options.query ?? {})) if (value !== undefined) query.set(name, String(value))
  const search = query.size ? `?${query}` : ""
  let reply: Response
  try {
    reply = await fetch(`/api${path}${search}`, {
      method,
      credentials: "same-origin",
      headers: options.body === undefined ? {} : { "Content-Type": "application/json" },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal,
    })
  } catch (error) {
    if (options.signal?.aborted) throw error
    throw new ApiError(0, "unreachable")
  }
  const text = await reply.text().catch(() => "")
  let data: unknown
  try {
    data = text ? JSON.parse(text) : undefined
  } catch {
    data = undefined // a proxy's HTML page
  }
  if (reply.ok) return data as T
  const { error, message, ...extra } = (typeof data === "object" && data !== null ? data : {}) as Record<string, unknown>
  const code = typeof error === "string" ? error : [502, 503, 504].includes(reply.status) ? "unreachable" : `http_${reply.status}`
  throw new ApiError(reply.status, code, typeof message === "string" ? message : "", extra)
}

/** A path segment from text that may hold anything. */
export const segment = encodeURIComponent

export function signInUrl(returnTo: string): string {
  return `/api/auth/github/login?return_to=${encodeURIComponent(returnTo)}`
}
