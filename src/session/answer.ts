import { oneLine } from "@/lib/text"
import type { AskItem } from "@/lib/types"

export type AskDraft = { picked: number[]; typed: string }

/** One question's answer as the one string the agent gets: the picked labels in the order they were offered, then what
 * was typed (as `dostuff/helpers/ui/ask_answers.py`). */
export function answerOf(item: AskItem, draft: AskDraft): string {
  const options = Array.isArray(item.options) ? item.options : []
  const labels = options.flatMap((option, i) => (draft.picked.includes(i) ? [oneLine(option.label)] : []))
  return [...labels, oneLine(draft.typed)].filter(Boolean).join(", ").slice(0, 10_000)
}
