import { FileVideo2 } from 'lucide-react'
import { useState } from 'react'
import { bytes } from '@/lib/format'

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

/** Vorschau in der echten Form des Videos. Kann der Browser sie nicht abspielen, bleibt der Upload möglich. */
export function Preview({ url, file, busy }: { url: string; file: File; busy: boolean }) {
  const [length, setLength] = useState<number | null>(null)
  const [broken, setBroken] = useState(false)
  return (
    <figure className="flex w-full flex-col items-center lg:items-end">
      {broken ? (
        <div className="grid aspect-video w-full max-w-md place-items-center rounded-panel border border-lilac/25 bg-coal p-6 text-center">
          <p className="max-w-xs text-[15px] text-mute"><FileVideo2 className="mx-auto mb-3 size-9 text-lilac" aria-hidden />Dieser Browser zeigt dafür keine Vorschau. Einreichen kannst du das Video trotzdem.</p>
        </div>
      ) : (
        <video src={url} controls={!busy} playsInline muted preload="metadata" aria-label="Vorschau deines Videos"
          onLoadedMetadata={(e) => { const v = e.currentTarget; if (!v.videoWidth) setBroken(true); if (Number.isFinite(v.duration)) setLength(v.duration) }}
          onDurationChange={(e) => { if (Number.isFinite(e.currentTarget.duration)) setLength(e.currentTarget.duration) }}
          onError={() => setBroken(true)}
          className="max-h-[28dvh] max-w-full rounded-panel border border-lilac/30 bg-black shadow-[0_30px_80px_-30px_rgb(139_61_255/0.9)] lg:max-h-[46dvh]" />
      )}
      <figcaption className="mt-3 flex max-w-full items-baseline gap-x-3 text-[14px] text-mute">
        <span className="truncate">{file.name}</span>
        <span className="figure shrink-0 text-[15px] text-ink">{bytes(file.size)}</span>
        {length !== null && <span className="figure shrink-0 text-[15px] text-ink">{clock(length)} min</span>}
      </figcaption>
    </figure>
  )
}
