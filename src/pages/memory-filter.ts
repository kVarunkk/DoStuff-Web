import { oneLine } from "@/lib/text"
import type { Fact, Memory } from "@/lib/types"

export function reposIn({ facts, episodes }: Memory): string[] {
  const names = [...facts.flatMap((fact) => [fact.repo, fact.written_by_repo]), ...episodes.map((episode) => episode.repo)]
  return [...new Set(names.filter((name): name is string => Boolean(name)))].sort()
}

/** As `GET /memory?repo=`: what a session on that repository would know, so facts for every repository stay. */
export function pick({ facts, episodes }: Memory, repo: string, search: string): Memory {
  const wanted = search.trim().toLowerCase()
  const has = (...texts: (string | null)[]) => !wanted || texts.some((text) => text?.toLowerCase().includes(wanted))
  return {
    facts: facts.filter((fact) => (!repo || fact.scope === "user" || fact.repo === repo) && has(fact.key, fact.value, fact.repo, fact.written_by_repo)),
    episodes: episodes.filter((episode) => (!repo || episode.repo === repo) && has(episode.anchor_event, episode.event_type, episode.repo)),
  }
}

/** Who wrote a fact that reaches further than the repository it came from: one repository's content can plant a fact for
 * the others (plan 5.3). "" when it is the repository's own. */
export function origin(fact: Fact): string {
  if (!fact.written_by_repo || fact.written_by_repo.toLowerCase() === fact.repo?.toLowerCase()) return ""
  return `Written by a session on ${oneLine(fact.written_by_repo)}, ${fact.scope === "user" ? "for all of your repositories" : "not by one of its own"}`
}
