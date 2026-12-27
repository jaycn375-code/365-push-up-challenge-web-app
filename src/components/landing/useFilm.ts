import { useReducedMotion } from 'framer-motion'
import { useLayoutEffect, type RefObject } from 'react'

const EASE = 'cubic-bezier(0.16, 1, 0.3, 1)'
/** Schnittliste der Eröffnung. Alles steht von Anfang an bedienbar im DOM und wird nur eingeblendet. */
const CUES: Record<string, { at: number; len: number; frames: Keyframe[]; ease?: string }> = {
  dark: { at: 250, len: 2100, frames: [{ opacity: 1 }, { opacity: 0 }], ease: 'ease-in-out' },
  beam: { at: 550, len: 1900, frames: [{ transform: 'translateX(-60vw) skewX(-14deg)', opacity: 0 }, { opacity: 1, offset: 0.25 }, { opacity: 0.9, offset: 0.7 }, { transform: 'translateX(130vw) skewX(-14deg)', opacity: 0 }], ease: 'cubic-bezier(0.5, 0, 0.3, 1)' },
  title: { at: 950, len: 1300, frames: [{ opacity: 0, filter: 'blur(26px)', transform: 'scale(1.07)' }, { opacity: 1, filter: 'blur(0)', transform: 'none' }] },
  title2: { at: 1250, len: 1200, frames: [{ opacity: 0, filter: 'blur(16px)', transform: 'translateX(-24px)' }, { opacity: 1, filter: 'blur(0)', transform: 'none' }] },
  sweep: { at: 1700, len: 1500, frames: [{ maskPosition: '100% 0', WebkitMaskPosition: '100% 0' }, { maskPosition: '0% 0', WebkitMaskPosition: '0% 0' }], ease: 'ease-in-out' },
  sub: { at: 1850, len: 900, frames: [{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }] },
  count: { at: 2250, len: 900, frames: [{ opacity: 0, transform: 'translateY(26px)' }, { opacity: 1, transform: 'none' }] },
  cta: { at: 2600, len: 900, frames: [{ opacity: 0, transform: 'translateY(20px)' }, { opacity: 1, transform: 'none' }] },
}
let played = false
export const filmPlayed = () => played

/** Spielt die Eröffnung einmal pro Besuch. Jede Eingabe springt ans Ende. */
export function useFilm(ref: RefObject<HTMLElement | null>) {
  const still = useReducedMotion()
  useLayoutEffect(() => {
    const root = ref.current
    if (!root || still || played) return
    const runs = [...root.querySelectorAll<HTMLElement>('[data-cue]')].flatMap((el) => {
      const c = CUES[el.dataset.cue!]
      return c ? [el.animate(c.frames, { delay: c.at, duration: c.len, easing: c.ease ?? EASE, fill: 'backwards' })] : []
    })
    const skip = () => { played = true; runs.forEach((a) => a.finish()) }
    const end = setTimeout(() => { played = true }, 3500)
    const on = ['pointerdown', 'keydown', 'wheel', 'touchmove'] as const
    on.forEach((e) => window.addEventListener(e, skip, { passive: true, once: true }))
    return () => { clearTimeout(end); runs.forEach((a) => a.cancel()); on.forEach((e) => window.removeEventListener(e, skip)) }
  }, [ref, still])
}
