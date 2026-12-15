import { memo } from "react"
import ReactMarkdown, { type Components } from "react-markdown"
import remarkGfm from "remark-gfm"
import { safeHref } from "@/lib/text"
import { LongText } from "./long-text"

const MAX_MARKDOWN = 60_000 // longer than any reply a person reads; parsing it would freeze the page

const components: Components = {
  a: ({ href, children }) => {
    const safe = safeHref(href)
    return safe ? <a href={safe} target="_blank" rel="noopener noreferrer">{children}</a> : <span>{children}</span>
  },
  // Loading a picture tells its server something, and the address can carry what the agent read: a link instead
  img: ({ src, alt }) => {
    const safe = safeHref(src)
    const name = `Image: ${alt || (typeof src === "string" ? src : "")}`
    return safe ? <a href={safe} target="_blank" rel="noopener noreferrer">{name}</a> : <span>{name}</span>
  },
  pre: ({ children }) => <pre tabIndex={0}>{children}</pre>,
  input: ({ checked }) => <span>{checked ? "[x] " : "[ ] "}</span>,
}

/** Model text as Markdown. The only place where text from a session becomes HTML: raw HTML stays text. */
export const Markdown = memo(function Markdown({ text }: { text: string }) {
  if (text.length > MAX_MARKDOWN) return <LongText text={text} />
  return (
    <div className="prose-agent">
      <ReactMarkdown remarkPlugins={[remarkGfm]} urlTransform={(url) => safeHref(url) ?? ""} components={components}>{text}</ReactMarkdown>
    </div>
  )
})
