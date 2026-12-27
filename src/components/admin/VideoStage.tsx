import { ExternalLink, Play, VideoOff } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { ReviewItem } from '@/api/types'
import { Button, Notice } from '@/components/ui'
import { bytes } from '@/lib/format'
import { errorText, useApp } from '@/state/app'

/** Lädt das Video erst auf Klick. Die Adresse ist kurzlebig und lässt sich bei Problemen neu holen. */
export function VideoStage({ item }: { item: ReviewItem }) {
  const { api } = useApp()
  const [url, setUrl] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const load = async () => {
    setBusy(true); setError(null)
    try { const u = await api.getVideoUrl(item.id); if (alive.current) setUrl(u) } catch (e) { if (alive.current) { setUrl(null); setError(errorText(e)) } } finally { if (alive.current) setBusy(false) }
  }
  if (url && !error) return <video src={url} controls playsInline autoPlay preload="metadata" aria-label={`Video von ${item.display_name}, Tag ${item.day_number}`} className="max-h-[52dvh] min-h-48 w-full rounded-xl bg-black object-contain" onError={() => setError('Das Video lässt sich hier nicht abspielen. Lade es neu oder öffne es direkt.')} />
  return (
    <div className="grid min-h-48 place-items-center rounded-xl border border-line bg-black/60 p-4 sm:min-h-64">
      {error ? (
        <div className="grid w-full gap-3">
          <Notice tone="error">{error}</Notice>
          <div className="flex flex-wrap gap-2"><Button variant="ghost" busy={busy} onClick={() => void load()}>Video neu laden</Button>
            {url && <a href={url} target="_blank" rel="noreferrer" className="inline-flex min-h-12 items-center gap-2 px-3 font-semibold text-lilac"><ExternalLink className="size-4" aria-hidden />Direkt öffnen</a>}</div>
        </div>
      ) : (
        <button type="button" onClick={() => void load()} disabled={busy} className="group grid min-h-36 w-full place-items-center content-center gap-3 rounded-lg disabled:opacity-60">
          <span className="grid size-18 place-items-center rounded-full bg-violet text-white shadow-[0_0_50px_-4px_rgb(139_61_255)] transition-transform duration-300 ease-cine group-hover:scale-105">{item.has_video ? <Play className="ml-1 size-7 fill-current" aria-hidden /> : <VideoOff className="size-7" aria-hidden />}</span>
          <span className="font-semibold">{busy ? 'Video wird geladen' : item.has_video ? 'Video ansehen' : 'Trotzdem versuchen'}</span>
          <span className="text-sm text-mute">{item.has_video ? item.size_bytes ? bytes(item.size_bytes) : 'Größe unbekannt' : 'Für diesen Tag ist kein Video mehr gespeichert.'}</span>
        </button>
      )}
    </div>
  )
}
