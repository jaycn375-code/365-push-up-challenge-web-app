import { useCallback, useEffect, useRef, useState } from 'react'
import { errorText } from '@/state/app'

/** Lädt Daten bei jedem Wechsel von `key` und auf Wunsch neu. Vorhandene Daten bleiben beim Nachladen sichtbar. */
export function useLoad<T>(load: () => Promise<T>, key: unknown) {
  const [state, setState] = useState<{ data: T | null; error: string | null }>({ data: null, error: null })
  const run = useRef(0)
  const fn = useRef(load)
  useEffect(() => { fn.current = load })
  const reload = useCallback(async (): Promise<T | null> => {
    const id = ++run.current
    try {
      const data = await fn.current()
      if (id === run.current) setState({ data, error: null })
      return data
    } catch (e) {
      if (id === run.current) setState((s) => ({ data: s.data, error: errorText(e) }))
      return null
    }
  }, [])
  useEffect(() => { void reload(); return () => { run.current++ } }, [reload, key])
  return { ...state, reload }
}
