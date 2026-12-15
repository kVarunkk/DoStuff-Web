import { useId, useState, type ReactNode } from "react"
import { LongText } from "@/components/long-text"
import { Button } from "@/components/ui/button"
import { Field, Input, Textarea } from "@/components/ui/field"
import { ErrorNote } from "@/components/ui/notes"
import { oneLine, plural, printable } from "@/lib/text"
import type { Answer, AskItem, Question } from "@/lib/types"
import { answerOf, type AskDraft } from "./answer"
import { answerable } from "./feed"

const MAX_ANSWER = 10_000
type Reply = Omit<Answer, "question_id">
type Part = { title: string; busy: boolean; send: (answer: Reply) => void }

/** What the agent waits for (REQ-14). It keeps what was typed until the answer is taken. */
export function QuestionCard({ question, onAnswer }: { question: Question; onAnswer: (body: Answer) => Promise<string> }) {
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState("")
  const title = useId()

  async function send(answer: Reply) {
    setBusy(true)
    setProblem("")
    setProblem(await onAnswer({ question_id: question.id, ...answer })) // "" when it was taken: the card goes
    setBusy(false)
  }
  const part: Part = { title, busy, send: (answer) => void send(answer) }

  return (
    <section aria-labelledby={title} className="rounded-2xl border border-warn/50 bg-raised p-4 shadow-lg shadow-black/5">
      {!answerable(question)
        ? (
          <>
            <h2 id={title} className="font-semibold">The agent asks something that can't be shown here in full</h2>
            <LongText className="mt-2" text={printable(question.preview || question.message || "")} />
            <p className="mt-2 text-sm text-muted">Cancel the turn and ask the agent to put it more briefly.</p>
          </>
        )
        : question.kind === "ask_user"
          ? <AskUser {...part} items={question.questions ?? []} />
          : <Approval {...part} question={question} />}
      <ErrorNote className="mt-3">{problem}</ErrorNote>
    </section>
  )
}

function Approval({ title, question, busy, send }: Part & { question: Question }) {
  const [feedback, setFeedback] = useState("")
  const batch = question.kind === "batch"
  const messages = batch ? question.messages ?? [] : [question.message ?? ""]
  const always = oneLine(question.always_label)
  const choice = (answer: string, look: "primary" | "plain" | "danger", text: ReactNode) => (
    <Button look={look} disabled={busy} className="shrink text-left whitespace-normal"
      onClick={() => send({ answer, ...(feedback.trim() ? { feedback: feedback.trim() } : {}) })}>{text}</Button>
  )
  return (
    <>
      <h2 id={title} className="font-semibold">{batch ? `The agent wants to do ${plural(messages.length, "thing")}. Allow them?` : "Allow this?"}</h2>
      <ol className="mt-2 grid max-h-72 gap-2 overflow-y-auto" tabIndex={0} aria-label="What the agent wants to do">
        {messages.map((message, i) => (
          <li key={i} className="flex gap-2 rounded-lg bg-surface px-3 py-2">
            {batch && <span className="font-mono text-xs text-muted">{i + 1}.</span>}
            <LongText className="min-w-0 flex-1" text={printable(message)} />
          </li>
        ))}
      </ol>
      <div className="mt-3">
        <Field label="Tell the agent something (optional)">
          {(ids) => <Input {...ids} value={feedback} maxLength={MAX_ANSWER} placeholder="What to do differently" onChange={(e) => setFeedback(e.target.value)} />}
        </Field>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {choice("yes", "primary", batch ? `Allow all ${messages.length}` : "Allow")}
        {always && choice("always", "plain", `Allow${batch ? " all" : ""}, and don't ask again this session for ${always}`)}
        {batch && choice("each", "plain", "Review each one")}
        {choice("no", "danger", batch ? "Deny all" : "Deny")}
      </div>
    </>
  )
}

function AskUser({ title, items, busy, send }: Part & { items: AskItem[] }) {
  const [drafts, setDrafts] = useState<AskDraft[]>(() => items.map(() => ({ picked: [], typed: "" })))
  const group = useId()
  const answers = items.map((item, i) => answerOf(item, drafts[i]!))
  const change = (at: number, draft: AskDraft) => setDrafts(drafts.map((old, i) => (i === at ? draft : old)))
  return (
    <form onSubmit={(e) => {
      e.preventDefault()
      send({ answers })
    }}>
      <h2 id={title} className="font-semibold">The agent has {items.length === 1 ? "a question" : `${items.length} questions`}</h2>
      {items.map((item, i) => {
        const draft = drafts[i]!
        const options = Array.isArray(item.options) ? item.options : []
        const several = Boolean(item.multi_select)
        const question = oneLine(item.question)
        return (
          <fieldset key={i} className="mt-3 grid gap-1.5">
            <legend className="mb-1.5 [overflow-wrap:anywhere]">
              {question}{several && <span className="text-sm text-muted"> (pick any number)</span>}
            </legend>
            {options.map((option, at) => (
              <label key={at} className="flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2 has-checked:border-accent has-checked:bg-surface">
                <input type={several ? "checkbox" : "radio"} name={`${group}-${i}`} className="mt-1 accent-accent" checked={draft.picked.includes(at)}
                  onChange={(e) => change(i, several
                    ? { ...draft, picked: e.target.checked ? [...draft.picked, at] : draft.picked.filter((one) => one !== at) }
                    : { picked: [at], typed: "" })} />
                <span className="[overflow-wrap:anywhere]">
                  {oneLine(option.label)}
                  <span className="block text-sm text-muted">{oneLine(option.description)}</span>
                </span>
              </label>
            ))}
            <Textarea rows={options.length ? 1 : 2} maxLength={MAX_ANSWER} value={draft.typed}
              aria-label={options.length ? `Your own answer to: ${question}` : `Answer to: ${question}`}
              placeholder={options.length ? "Or type your own answer" : "Your answer"}
              onChange={(e) => change(i, { picked: several || !e.target.value ? draft.picked : [], typed: e.target.value })} />
          </fieldset>
        )
      })}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="submit" look="primary" disabled={busy || answers.some((answer) => !answer)}>{items.length === 1 ? "Send answer" : "Send answers"}</Button>
        <Button disabled={busy} onClick={() => send({})}>Don't answer</Button>
      </div>
    </form>
  )
}
