/** Kleine synthetische Klänge. Standardmäßig aus; aktiv nur nach ausdrücklichem Einschalten. */
type Cue = 'click' | 'success' | 'milestone'
const KEY = 'pushup-sound'
let on = false
let ctx: AudioContext | null = null
const subs = new Set<() => void>()
try { on = localStorage.getItem(KEY) === '1' } catch { /* Speicher gesperrt */ }

const NOTES: Record<Cue, [freq: number, at: number, len: number, gain: number][]> = {
  click: [[620, 0, 0.05, 0.05]],
  success: [[392, 0, 0.35, 0.1], [587, 0.09, 0.4, 0.1], [784, 0.18, 0.7, 0.1]],
  milestone: [[196, 0, 1.4, 0.12], [392, 0.1, 1.2, 0.09], [494, 0.22, 1.2, 0.09], [587, 0.34, 1.2, 0.09], [784, 0.5, 1.8, 0.11]],
}

export const sound = {
  get on() { return on },
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f) } },
  toggle() {
    on = !on
    try { localStorage.setItem(KEY, on ? '1' : '0') } catch { /* egal */ }
    subs.forEach((f) => f())
    if (on) sound.play('success')
  },
  play(cue: Cue) {
    if (!on || !navigator.userActivation?.hasBeenActive) return
    try {
      ctx ??= new AudioContext()
      void ctx.resume()
      for (const [freq, at, len, gain] of NOTES[cue]) {
        const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at
        o.type = 'triangle'; o.frequency.value = freq
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + len)
        o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len + 0.05)
      }
    } catch { /* Audio nicht verfügbar */ }
  },
}
