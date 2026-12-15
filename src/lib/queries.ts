import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query"
import { api, ApiError, segment } from "./api"
import type {
  AgentSettings, ApiToken, FileDiff, McpServer, Memory, ModelKeys, ProxySecret, RepoList, Session, SessionDetail,
  SessionStatus, User, Workspace,
} from "./types"

export const PAGE_SIZE = 20
export const POLL_MS = 10_000

export const retry = (failures: number, error: unknown): boolean =>
  failures < 2 && !(error instanceof ApiError && error.status >= 400 && error.status < 500)

export const me = queryOptions({ queryKey: ["me"], queryFn: () => api<User>("GET", "/me"), staleTime: 5 * 60_000 })

export const repos = queryOptions({ queryKey: ["repos"], queryFn: () => api<RepoList>("GET", "/me/repos"), staleTime: 60_000 })
export const freshRepos = () => api<RepoList>("GET", "/me/repos", { query: { fresh: true } })

export const modelKeys = queryOptions({ queryKey: ["model-keys"], queryFn: () => api<ModelKeys>("GET", "/me/model-keys") })
export const agentSettings = queryOptions({ queryKey: ["settings"], queryFn: () => api<AgentSettings>("GET", "/me/settings") })
export const tokens = queryOptions({
  queryKey: ["tokens"],
  queryFn: async () => (await api<{ tokens: ApiToken[] }>("GET", "/me/tokens")).tokens,
})
export const secrets = queryOptions({
  queryKey: ["secrets"],
  queryFn: async () => (await api<{ secrets: ProxySecret[] }>("GET", "/me/proxy-secrets")).secrets,
})
export const mcpServers = queryOptions({
  queryKey: ["mcp"],
  queryFn: async () => (await api<{ servers: McpServer[] }>("GET", "/me/mcp-servers")).servers,
})
export const memory = queryOptions({ queryKey: ["memory"], queryFn: () => api<Memory>("GET", "/memory") })

/** Every page that is loaded is read again on each poll, one after the other, so rows neither vanish nor repeat. */
export const sessions = (status: SessionStatus | "") => infiniteQueryOptions({
  queryKey: ["sessions", status],
  queryFn: async ({ pageParam, signal }) => (await api<{ sessions: Session[] }>("GET", "/sessions", {
    query: { limit: PAGE_SIZE, status: status || undefined, before: pageParam || undefined }, signal,
  })).sessions,
  initialPageParam: "",
  getNextPageParam: (last) => (last.length < PAGE_SIZE ? undefined : last.at(-1)?.id),
  refetchInterval: POLL_MS,
  refetchIntervalInBackground: false,
})

export const session = (id: string) => queryOptions({
  queryKey: ["session", id],
  queryFn: () => api<SessionDetail>("GET", `/sessions/${segment(id)}`),
})
export const workspace = (id: string) => queryOptions({
  queryKey: ["workspace", id],
  queryFn: () => api<Workspace>("GET", `/sessions/${segment(id)}/workspace`),
})
export const fileDiff = (id: string, path: string) => queryOptions({
  queryKey: ["workspace", id, "diff", path],
  queryFn: () => api<FileDiff>("GET", `/sessions/${segment(id)}/workspace/diff`, { query: { path } }),
})
