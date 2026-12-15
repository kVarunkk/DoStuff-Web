import { MenuButton } from "@/components/shell"
import { Bone, BoneLine, Waiting } from "@/components/ui/skeleton"

/** A conversation that is still being read. */
export function TranscriptWaiting() {
  return (
    <Waiting className="grid gap-9">
      {[0, 1].map((turn) => (
        <div key={turn}>
          <Bone className={turn ? "ml-auto h-10 w-2/5 rounded-2xl" : "ml-auto h-10 w-3/5 rounded-2xl"} />
          <div className="mt-6 grid gap-2">
            <BoneLine className="w-4/5" /><BoneLine className="w-2/5" /><BoneLine className="w-1/2" /><BoneLine className="w-2/3" />
          </div>
        </div>
      ))}
    </Waiting>
  )
}

/** The whole page, before anything about the session is known. Its parts are where the real ones will be. */
export function SessionWaiting() {
  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 items-center gap-1.5 border-b px-2 py-2 lg:px-4">
        <MenuButton />
        <div aria-hidden className="min-w-0 flex-1 max-lg:pl-1">
          <BoneLine className="w-56 max-w-full" />
          <span className="flex h-4 items-center"><Bone className="h-2.5 w-40" /></span>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-hidden px-4 [scrollbar-gutter:stable]"><div className="mx-auto max-w-3xl py-6"><TranscriptWaiting /></div></div>
      <div aria-hidden className="shrink-0 overflow-hidden [scrollbar-gutter:stable] px-3 pt-1 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-4">
        <div className="mx-auto h-25 max-w-3xl rounded-2xl border bg-raised" />
      </div>
    </div>
  )
}
