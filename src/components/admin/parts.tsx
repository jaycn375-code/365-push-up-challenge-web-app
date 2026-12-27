import { useCallback, useRef, useState, type ReactNode } from 'react'
import { Button, Modal, Notice, cx } from '@/components/ui'
import { errorText } from '@/state/app'

/** Auswahl zwischen wenigen Ansichten. */
export function Segmented<T extends string>({ label, value, options, onChange, className }: { label: string; value: T; options: { value: T; label: string; count?: number }[]; onChange: (v: T) => void; className?: string }) {
  return (
    <div role="group" aria-label={label} className={cx('flex w-full rounded-xl border border-line bg-black/35 p-1 sm:w-auto', className)}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}
          className={cx('min-h-11 flex-1 whitespace-nowrap sm:flex-none rounded-lg px-2.5 text-[14px] font-semibold transition-colors duration-300 sm:px-4', value === o.value ? 'bg-raise text-ink shadow-[inset_0_1px_0_rgb(255_255_255/0.12),inset_0_-2px_0_var(--color-violet)]' : 'text-mute hover:text-ink')}>
          {o.label}{o.count !== undefined && ' '}{o.count !== undefined && <span className="ml-1.5 tabular-nums text-mute">{o.count}</span>}
        </button>))}
    </div>
  )
}

export function Switch({ checked, onChange, label, hint, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: ReactNode; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)} className="flex min-h-12 w-full items-center justify-between gap-5 py-1 text-left disabled:opacity-45">
      <span><span className="block font-medium">{label}</span>{hint && <span className="mt-0.5 block text-sm text-mute">{hint}</span>}</span>
      <span aria-hidden className={cx('relative h-8 w-14 shrink-0 rounded-full border transition-colors duration-300', checked ? 'border-lilac bg-violet' : 'border-faint bg-black/40')}>
        <span className={cx('absolute left-1 top-1/2 size-5.5 -translate-y-1/2 rounded-full transition-transform duration-300 ease-cine', checked ? 'translate-x-6 bg-white' : 'bg-mute')} />
      </span>
    </button>
  )
}

export function LoadError({ error, retry }: { error: string; retry: () => void }) {
  return <Notice tone="error" action={<Button variant="ghost" onClick={retry}>Erneut laden</Button>}>{error}</Notice>
}
export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="border-l-2 border-violet py-2 pl-5"><p className="text-lg font-semibold">{title}</p>{children && <p className="mt-1 max-w-xl text-mute">{children}</p>}</div>
}

export interface Ask { title: string; body: ReactNode; action: string; danger?: boolean; run: () => Promise<void> }
/** Rückfrage vor folgenreichen Aktionen. Fehler bleiben im Dialog sichtbar. */
export function useConfirm(): [(a: Ask) => void, ReactNode] {
  const [ask, setAsk] = useState<Ask | null>(null)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const lock = useRef(false)
  const start = useCallback((a: Ask) => { setAsk(a); setError(null); setOpen(true) }, [])
  const close = () => { if (!lock.current) setOpen(false) }
  const go = async () => {
    if (!ask || lock.current) return
    lock.current = true; setBusy(true); setError(null)
    try { await ask.run(); setOpen(false) } catch (e) { setError(errorText(e)) } finally { lock.current = false; setBusy(false) }
  }
  return [start, (
    <Modal key="confirm" open={open} onClose={close} title={ask?.title ?? ''}>
      <div className="grid gap-3 text-mute">{ask?.body}</div>
      {error && <div className="mt-4"><Notice tone="error">{error}</Notice></div>}
      <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="quiet" disabled={busy} onClick={close}>Abbrechen</Button>
        <Button variant={ask?.danger ? 'danger' : 'primary'} busy={busy} onClick={() => void go()}>{ask?.action}</Button>
      </div>
    </Modal>
  )]
}
