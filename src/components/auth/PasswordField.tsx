import { Eye, EyeOff } from 'lucide-react'
import { useId, useState, type InputHTMLAttributes } from 'react'
import { cx } from '@/components/ui'
import { MIN_PASSWORD } from './rules'

/** Passwortfeld mit Anzeigen-Schalter. `ramp` zeigt die Mindestlänge als acht Pfeiler. */
export function PasswordField({ label, error, ramp, value, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'type'> & { label: string; error?: string; ramp?: boolean; value: string }) {
  const id = useId()
  const [show, setShow] = useState(false)
  const Icon = show ? EyeOff : Eye
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-mute">{label}</label>
      <div className="relative">
        <input {...rest} id={id} value={value} type={show ? 'text' : 'password'} autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-invalid={!!error || undefined} aria-describedby={error || ramp ? `${id}-h` : undefined}
          className="h-13 w-full rounded-xl border border-line bg-black/40 pl-4 pr-14 text-base text-ink outline-none transition-[border-color,box-shadow] duration-300 focus:border-lilac focus:shadow-[0_0_0_4px_rgb(139_61_255/0.22)] aria-invalid:border-stop" />
        <button type="button" onClick={() => setShow(!show)} aria-pressed={show} aria-label="Passwort anzeigen" className="absolute right-1 top-1 grid size-11 place-items-center rounded-lg text-mute transition-colors hover:text-ink"><Icon className="size-5" aria-hidden /></button>
      </div>
      {(error || ramp) && (
        <div className="mt-2 flex items-end gap-3">
          {ramp && <span aria-hidden className="flex h-5 shrink-0 items-end gap-[3px]">{Array.from({ length: MIN_PASSWORD }, (_, i) => <i key={i} className={cx('w-1.5 rounded-[1.5px] transition-colors duration-300', i >= value.length ? 'bg-white/18' : value.length >= MIN_PASSWORD ? 'bg-white' : 'bg-violet')} style={{ height: `${30 + i * 10}%` }} />)}</span>}
          <p id={`${id}-h`} className={cx('text-sm leading-5', error ? 'text-stop' : 'text-mute')}>{error ?? `Mindestens ${MIN_PASSWORD} Zeichen`}</p>
        </div>
      )}
    </div>
  )
}
