// What the server sends. Routes as built in ../dostuff-server (agent-1 plan/2026-12-15-web-app/spec.md section 1).

export type User = { id: string; login: string; avatar_url: string | null; created_at: string }

export type Repo = { full_name: string; default_branch: string; private: boolean }
export type Installation = { id: number; account: string; repos: Repo[] }
export type RepoList = { install_url: string; installations: Installation[] }

export type ModelKey = { provider: string; last4: string; created_at: string; updated_at: string }
export type ModelKeys = { keys: ModelKey[]; providers: string[] }

export const PERMISSION_MODES = ["ask", "allowlist", "auto", "plan"] as const
export type PermissionMode = (typeof PERMISSION_MODES)[number]
export type AgentSettings = {
  model: string | null
  permission_mode: PermissionMode
  allow: string[]
  max_turns: number | null
}

export type ApiToken = {
  id: string; name: string | null; kind: "cli" | "web" | "ci"; last4: string
  created_at: string; last_used_at: string | null; expires_at: string | null; current: boolean
}

export type ProxySecret = {
  repo: string; name: string; url: string; header: string; last4: string; created_at: string; updated_at: string
}

export const SESSION_STATUSES = ["queued", "starting", "running", "idle", "stopped", "failed"] as const
export type SessionStatus = (typeof SESSION_STATUSES)[number]
export type Session = {
  id: string; title: string; repo: string; base_branch: string; branch: string; model: string
  status: SessionStatus; error: string | null; pr_url: string | null; spent_usd: number
  created_at: string; updated_at: string
}
export type SessionDetail = Session & { question: Question | null; last_event_n: number }

export type AskOption = { label?: unknown; description?: unknown }
export type AskItem = { question?: unknown; options?: AskOption[]; multi_select?: unknown }
export type Question = {
  id: string
  kind: string
  message?: string | null
  messages?: string[] | null
  always_label?: string | null
  questions?: AskItem[] | null
  truncated?: boolean
  preview?: string
}
export type Answer = { question_id: string; answer?: string; feedback?: string; answers?: string[] }

export type ChangedFile = {
  path: string; status: string; additions: number; deletions: number
  binary: boolean; uncommitted: boolean; old_path?: string
}
export type Workspace = {
  source: "checkpoint" | "branch"; as_of: string; branch: string; base: string; head: string
  ahead: number; pushed: boolean; files: ChangedFile[]
  truncated: { files: boolean; commits: boolean }; compare_url: string
}
export type FileDiff = { path: string | null; status: string | null; binary: boolean; diff: string; reason?: string }

export type Fact = {
  key: string; value: string; scope: "user" | "project"; repo: string | null
  written_by_repo: string | null; updated_at_epoch: number
}
export type Episode = { id: string; repo: string; event_type: string; anchor_event: string; created_at_epoch: number }
export type Memory = { facts: Fact[]; episodes: Episode[] }

export type McpServer = {
  name: string; url: string; auth: "oauth" | "key" | "none"; status: "ready" | "signin_needed"; updated_at?: string
}

/** A message of `WS /sessions/{id}/stream`. Everything but `type` is checked where it is used. */
export type StreamMessage = { type: string; n?: number; [field: string]: unknown }
