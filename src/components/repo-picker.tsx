import { Autocomplete } from "@base-ui/react/autocomplete"
import { useQuery } from "@tanstack/react-query"
import { ComboboxContent, ComboboxInput, ComboboxItem, ComboboxList } from "@/components/ui/combobox"
import { sentence } from "@/lib/api"
import { repos } from "@/lib/queries"
import { FormField } from "./form"
import { ErrorNote } from "./notes"

/** Pick one, or type any name: the list can be a minute old, or fail. shadcn's combobox, with a free text inside. */
export function RepoPicker({ value, onChange, help }: { value: string; onChange: (name: string) => void; help?: string }) {
  const list = useQuery(repos)
  const names = list.data?.installations.flatMap((installation) => installation.repos.map((repo) => repo.full_name)) ?? []
  return (
    <>
      <FormField label="Repository" help={help}>
        {(ids) => (
          <Autocomplete.Root items={names} value={value} onValueChange={(next) => onChange(next)} openOnInputClick>
            <ComboboxInput {...ids} className="w-full" required placeholder="owner/name" autoCapitalize="off" spellCheck={false} />
            <ComboboxContent>
              <ComboboxList>{(name: string) => <ComboboxItem key={name} value={name}>{name}</ComboboxItem>}</ComboboxList>
            </ComboboxContent>
          </Autocomplete.Root>
        )}
      </FormField>
      {list.error && <ErrorNote>{sentence(list.error)}</ErrorNote>}
    </>
  )
}
