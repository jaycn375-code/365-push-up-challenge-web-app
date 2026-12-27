import { useRef, useState, type FormEvent } from 'react'
import { errorText } from '@/state/app'

type Errors<K extends string> = Partial<Record<K, string>>
/** Prüft beim Verlassen eines Felds und beim Absenden; springt dann zum ersten Fehler. */
export function useForm<K extends string>(initial: Record<K, string>, rules: Partial<Record<K, (v: string) => string | undefined>>, submit: (v: Record<K, string>) => Promise<void>) {
  const [values, setValues] = useState(initial)
  const [errors, setErrors] = useState<Errors<K>>({})
  const [failure, setFailure] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  const field = (name: K) => ({
    name, value: values[name], error: errors[name],
    onChange: (e: { target: { value: string } }) => {
      const v = e.target.value
      setValues((s) => ({ ...s, [name]: v }))
      if (errors[name]) setErrors((s) => ({ ...s, [name]: rules[name]?.(v) }))
    },
    onBlur: () => { if (values[name]) setErrors((s) => ({ ...s, [name]: rules[name]?.(values[name]) })) },
  })
  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    const next: Errors<K> = {}
    for (const k of Object.keys(values) as K[]) { const m = rules[k]?.(values[k]); if (m) next[k] = m }
    setErrors(next); setFailure(null)
    const first = (Object.keys(values) as K[]).find((k) => next[k])
    if (first) { form.current?.querySelector<HTMLInputElement>(`[name="${first}"]`)?.focus(); return }
    setBusy(true)
    try { await submit(values) } catch (err) { setFailure(errorText(err)) } finally { setBusy(false) }
  }
  return { field, failure, busy, form: { ref: form, onSubmit, noValidate: true } }
}
