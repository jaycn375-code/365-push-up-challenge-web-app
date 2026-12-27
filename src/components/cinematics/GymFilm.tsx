import { useReducedMotion } from 'framer-motion'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { cx } from '@/components/ui'

export type FilmName = 'hero' | 'hero-m' | 'plank' | 'chalk' | 'gym'
const src = (name: string, ext: string) => `${import.meta.env.BASE_URL}media/${name}.${ext}`
const upMq = matchMedia('(max-aspect-ratio: 4/5)')
const onTurn = (f: () => void) => { upMq.addEventListener('change', f); return () => upMq.removeEventListener('change', f) }
const saveData = () => !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData

/**
 * Stummer Hintergrundfilm. Das Standbild liegt immer darunter; das Video blendet erst ein, wenn es
 * wirklich läuft. Fehlt eine Datei, bleibt das Standbild bzw. eine dunkle Fläche stehen.
 */
export function GymFilm({ name: wide, portrait, className, position: at = '50% 50%', eager = false }: { name: FilmName; /** Eigener Hochkantfilm für schmale Bildschirme */ portrait?: FilmName; className?: string; position?: string; eager?: boolean }) {
  const upright = useSyncExternalStore(onTurn, () => upMq.matches)
  const name = upright && portrait ? portrait : wide
  const position = upright && portrait ? '50% 50%' : at
  const box = useRef<HTMLDivElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const still = useReducedMotion()
  const [near, setNear] = useState(eager)
  const [poster, setPoster] = useState(true)
  const [film, setFilm] = useState(true)
  const [running, setRunning] = useState(false)
  const play = near && film && !still && !saveData()

  useEffect(() => { setPoster(true); setFilm(true); setRunning(false) }, [name])
  useEffect(() => {
    const el = box.current
    if (!el || near) return
    const io = new IntersectionObserver(([e]) => { if (e?.isIntersecting) setNear(true) }, { rootMargin: '60% 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [near])
  useEffect(() => {
    const el = box.current, v = video.current
    if (!play || !el || !v) return
    v.muted = true // React setzt das Attribut nicht zuverlässig; ohne muted verweigern Browser den Autostart.
    const io = new IntersectionObserver(([e]) => { if (e?.isIntersecting) v.play().catch(() => { /* Standbild bleibt */ }); else v.pause() }, { threshold: 0.05 })
    io.observe(el)
    return () => { io.disconnect(); v.pause() }
  }, [play, name])

  return (
    <div ref={box} aria-hidden className={cx('overflow-hidden bg-void', className)}>
      {near && poster && <img src={src(name, 'jpg')} alt="" decoding="async" fetchPriority={eager ? 'high' : 'auto'} onError={() => setPoster(false)} className="absolute inset-0 size-full object-cover" style={{ objectPosition: position }} />}
      {play && (
        <video ref={video} key={name} muted loop playsInline preload="metadata" tabIndex={-1} onPlaying={() => setRunning(true)} className={cx('absolute inset-0 size-full object-cover transition-opacity duration-700', running ? 'opacity-100' : 'opacity-0')} style={{ objectPosition: position }}>
          <source src={src(name, 'webm')} type="video/webm" />
          <source src={src(name, 'mp4')} type="video/mp4" onError={() => setFilm(false)} />
        </video>
      )}
    </div>
  )
}
