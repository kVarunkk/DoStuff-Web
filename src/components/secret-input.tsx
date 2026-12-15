import type { Secret } from "@/lib/secret"
import { Field, Input } from "./ui/field"

/** The only input for keys: no autofill, no spell checker, no password manager. */
export function SecretInput({ label, help, secret }: { label: string; help?: string; secret: Secret }) {
  return (
    <Field label={label} help={help}>
      {(ids) => (
        <Input {...ids} type="password" required value={secret.value} onChange={(e) => secret.setValue(e.target.value)} className="font-mono"
          autoComplete="new-password" autoCapitalize="off" spellCheck={false} data-1p-ignore data-lpignore="true" />
      )}
    </Field>
  )
}
