import { useQueries } from "@tanstack/react-query"
import { CircleCheck, CircleDashed } from "lucide-react"
import type { ReactNode } from "react"
import { Link } from "react-router"
import { Outside, Page } from "@/components/page"
import { buttonVariants } from "@/components/ui/button"
import { ErrorNote } from "@/components/notes"
import { RowsWaiting } from "@/components/waiting"
import { sentence } from "@/lib/api"
import { agentSettings, modelKeys, repos } from "@/lib/queries"
import type { AgentSettings, ModelKeys, RepoList } from "@/lib/types"

export type Steps = { installed: boolean; key: boolean; model: boolean }

/** What a session needs to start. The key must be for the model's provider, once a model is chosen. */
export function setupSteps(list: RepoList, keys: ModelKeys, settings: AgentSettings): Steps {
  const provider = settings.model?.split("/")[0]
  return {
    installed: list.installations.some((installation) => installation.repos.length > 0),
    key: keys.keys.some((key) => !provider || key.provider === provider),
    model: Boolean(settings.model),
  }
}

function Step({ done, title, children }: { done: boolean; title: string; children: ReactNode }) {
  const Mark = done ? CircleCheck : CircleDashed
  return (
    <li className="flex gap-3 py-5">
      <Mark aria-hidden className={done ? "mt-0.5 size-6 shrink-0 text-good" : "mt-0.5 size-6 shrink-0 text-muted-foreground"} />
      <div>
        <h2 className="font-medium">{title} <span className="ml-1 text-sm font-normal text-muted-foreground">{done ? "Done" : "Not done"}</span></h2>
        <div className="mt-1 text-muted-foreground">{children}</div>
      </div>
    </li>
  )
}

const inline = "text-signal underline underline-offset-2"

export function SetupPage() {
  const [list, keys, settings] = useQueries({ queries: [repos, modelKeys, agentSettings] })
  const error = list.error ?? keys.error ?? settings.error
  const ready = list.data && keys.data && settings.data
  const steps = ready && setupSteps(list.data, keys.data, settings.data)
  const provider = settings.data?.model?.split("/")[0]
  return (
    <Page title="Set up" intro="A session needs three things.">
      {error && <ErrorNote>{sentence(error)}</ErrorNote>}
      {!error && !steps && <RowsWaiting lines={["base", "base"]} row="py-5.5" action={false} />}
      {steps && (
        <>
          <ol className="divide-y overflow-hidden rounded-xl border bg-card [&>li]:px-4">
            <Step done={steps.installed} title="A repository it may work on">
              <Outside href={list.data.install_url}>Install the GitHub App</Outside> on at least one repository you can push to. <Link to="/repos" className={inline}>See your repositories</Link>
            </Step>
            <Step done={steps.key} title={provider ? `A model key for ${provider}` : "A model key"}>
              The agent's model runs on your own account with the provider. <Link to="/settings/keys" className={inline}>Add a key</Link>
            </Step>
            <Step done={steps.model} title="A model">
              {settings.data.model ? <>You chose {settings.data.model}. </> : "Each new session starts with it. "}
              <Link to="/settings/agent" className={inline}>Choose a model</Link>
            </Step>
          </ol>
          {steps.installed && steps.key && steps.model && (
            <div><Link to="/sessions/new" className={buttonVariants()}>Start your first session</Link></div>
          )}
        </>
      )}
    </Page>
  )
}
