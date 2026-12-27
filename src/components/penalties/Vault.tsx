import { motion } from 'framer-motion'
import { useMemo } from 'react'
import { EASE } from '@/components/ui'
import { TOTAL_DAYS } from '@/lib/challenge'
import { euro } from '@/lib/format'

const CX = 132, RX = 92, RY = 23, FLOOR = 396, TALL = 300, MAX_DISCS = 20
const STEPS = [100, 200, 500, 1000, 2000, 5000, 10_000, 20_000, 50_000, 100_000, 200_000, 500_000, 1_000_000, 5_000_000]

/** Wert einer vollen Scheibe: möglichst der Strafbetrag selbst, sonst die nächste glatte Stufe, die in die Säule passt. */
function discValue(total: number, penalty: number | null) {
  if (penalty && total / penalty <= MAX_DISCS) return penalty
  return STEPS.find((s) => total / s <= MAX_DISCS) ?? Math.ceil(total / MAX_DISCS)
}
const split = (cents: number, unit: number) => {
  const full = Math.floor(cents / unit), rest = cents % unit
  return [...Array.from({ length: full }, () => 1), ...(rest ? [rest / unit] : [])]
}
const r2 = (n: number) => Math.round(n * 100) / 100

/** Riffelung des Münzrands: dieselben senkrechten Linien wie die Pfeiler der Arena. */
function reeding(bottom: number, h: number) {
  let d = ''
  for (let i = -21; i <= 21; i++) {
    const a = (i / 22) * (Math.PI / 2)
    d += `M${r2(CX + RX * Math.sin(a))} ${r2(bottom - h + RY * Math.cos(a))}v${r2(h)}`
  }
  return d
}
const side = (bottom: number, h: number) =>
  `M${CX - RX} ${r2(bottom - h)}A${RX} ${RY} 0 0 0 ${CX + RX} ${r2(bottom - h)}L${CX + RX} ${r2(bottom)}A${RX} ${RY} 0 0 1 ${CX - RX} ${r2(bottom)}Z`

/** Bodenring mit 365 Strichen; vergangene Tage leuchten. */
function ring(from: number, to: number) {
  let d = ''
  for (let i = from; i < to; i++) {
    const a = Math.PI / 2 + (i / TOTAL_DAYS) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a)
    d += `M${r2(CX + 113 * c)} ${r2(FLOOR + 31 * s)}L${r2(CX + 125 * c)} ${r2(FLOOR + 36 * s)}`
  }
  return d
}

/** Lichtsäule der gemeinsamen Kasse: bezahlt = massive Scheiben unten, offen = hohle Scheiben darüber. Höhe ist exakt proportional. */
export function Vault({ paid, open, penalty, day }: { paid: number; open: number; penalty: number | null; day: number }) {
  const total = paid + open
  const unit = discValue(total, penalty)
  const { discs, label } = useMemo(() => {
    const parts = [...split(paid, unit).map((share) => ({ solid: true, share })), ...split(open, unit).map((share) => ({ solid: false, share }))]
    const pitch = Math.min(27, TALL / Math.max(1, total / unit))
    let y = FLOOR
    const discs = parts.map((p) => { const step = pitch * p.share, h = Math.max(1.5, step - Math.min(3.5, step * 0.22)); const d = { ...p, bottom: y, h }; y -= step; return d })
    const paidTop = FLOOR - (paid / unit) * pitch
    const mid = { paid: (FLOOR + paidTop) / 2 + RY / 2, open: (paidTop + y) / 2 + RY / 2 }
    // Beschriftungen nie übereinander
    if (paid && open && mid.paid - mid.open < 56) { const c = (mid.paid + mid.open) / 2; mid.paid = Math.min(c + 28, FLOOR); mid.open = mid.paid - 56 }
    return { discs, label: mid }
  }, [paid, open, unit, total])
  const rings = useMemo(() => [ring(0, day), ring(day, TOTAL_DAYS)], [day])
  const TOP = 64
  const tag = (text: string, cents: number, y: number, at: number, solid: boolean) => (
    <motion.g initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.6, delay: 0.5 }}>
      <path d={`M${CX + RX + 5} ${r2(at)}h8L${CX + RX + 21} ${r2(y)}h6`} fill="none" stroke={solid ? '#e9dcff' : '#b98aff'} strokeWidth="1" strokeDasharray={solid ? undefined : '3 3'} />
      <text x={CX + RX + 32} y={r2(y - 4)} fill="#aaa1bd" fontSize="14">{text}</text>
      <text x={CX + RX + 32} y={r2(y + 17)} fill="#f6f3fc" fontSize="20" className="figure">{euro(cents)}</text>
    </motion.g>
  )
  return (
    <figure className="m-0">
      <svg viewBox="0 0 372 448" className="mx-auto block w-full max-w-[30rem]" role="img" aria-label={total ? `Gemeinsame Kasse: ${euro(paid)} bezahlt, ${euro(open)} offen.` : 'Die gemeinsame Kasse ist leer.'}>
        <defs>
          <linearGradient id="v-solid"><stop offset="0" stopColor="#2a0f5c" /><stop offset=".2" stopColor="#7430ea" /><stop offset=".4" stopColor="#d6a8ff" /><stop offset=".48" stopColor="#fff" /><stop offset=".58" stopColor="#b98aff" /><stop offset=".8" stopColor="#6a28dc" /><stop offset="1" stopColor="#24104c" /></linearGradient>
          <linearGradient id="v-hollow"><stop offset="0" stopColor="#8b3dff" stopOpacity=".3" /><stop offset=".45" stopColor="#b98aff" stopOpacity=".1" /><stop offset="1" stopColor="#8b3dff" stopOpacity=".32" /></linearGradient>
          <radialGradient id="v-top" cx=".42" cy=".4"><stop offset="0" stopColor="#c79bff" /><stop offset=".55" stopColor="#7a38e8" /><stop offset="1" stopColor="#3f1a8c" /></radialGradient>
          <radialGradient id="v-glow"><stop offset="0" stopColor="#8b3dff" stopOpacity=".55" /><stop offset="1" stopColor="#8b3dff" stopOpacity="0" /></radialGradient>
          <linearGradient id="v-glass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#b98aff" stopOpacity="0" /><stop offset="1" stopColor="#b98aff" stopOpacity=".55" /></linearGradient>
          <linearGradient id="v-beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8b3dff" stopOpacity="0" /><stop offset="1" stopColor="#8b3dff" stopOpacity=".2" /></linearGradient>
        </defs>
        <ellipse cx={CX} cy={FLOOR + 6} rx="132" ry="46" fill="url(#v-glow)" opacity={total ? 1 : 0.55} />
        <path d={rings[1]} stroke="#5b4b80" strokeWidth=".8" />
        <path d={rings[0]} stroke="#e9dcff" strokeWidth=".9" />
        {/* Glasröhre, Rückseite */}
        <rect x={CX - RX - 5} y={TOP} width={2 * RX + 10} height={FLOOR - TOP} fill="url(#v-beam)" />
        <ellipse cx={CX} cy={FLOOR} rx={RX + 5} ry={RY + 2} fill="#0f0d15" stroke="#b98aff" strokeOpacity=".7" />
        {discs.map((d, i) => (
          <motion.g key={`${d.solid}${i}`} initial={{ opacity: 0, y: -70 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: 0.1 + i * 0.045, ease: EASE }}>
            <path d={side(d.bottom, d.h)} fill={d.solid ? 'url(#v-solid)' : 'url(#v-hollow)'} stroke={d.solid ? 'none' : '#b98aff'} strokeOpacity=".75" strokeWidth=".9" />
            <path d={reeding(d.bottom, d.h)} stroke={d.solid ? '#1a0838' : '#b98aff'} strokeOpacity={d.solid ? 0.55 : 0.28} strokeWidth={d.solid ? 1.6 : 0.8} />
            <ellipse cx={CX} cy={r2(d.bottom - d.h)} rx={RX} ry={RY} fill={d.solid ? 'url(#v-top)' : '#140d24'} fillOpacity={d.solid ? 1 : 0.82} stroke={d.solid ? '#fff' : '#b98aff'} strokeWidth={d.solid ? 1.3 : 1} />
            <ellipse cx={CX} cy={r2(d.bottom - d.h)} rx={RX - 13} ry={RY - 3.6} fill="none" stroke={d.solid ? '#e9dcff' : '#b98aff'} strokeOpacity={d.solid ? 0.55 : 0.35} strokeWidth=".8" />
          </motion.g>))}
        {/* Glasröhre, Vorderkanten */}
        <path d={`M${CX - RX - 5} ${TOP}V${FLOOR}M${CX + RX + 5} ${TOP}V${FLOOR}`} stroke="url(#v-glass)" />
        <ellipse cx={CX} cy={TOP} rx={RX + 5} ry={RY + 2} fill="none" stroke="#b98aff" strokeOpacity=".28" />
        {open > 0 && tag('Offen', open, label.open, Math.min(FLOOR, label.open), false)}
        {paid > 0 && tag('Bezahlt', paid, label.paid, Math.min(FLOOR, label.paid), true)}
      </svg>
      {total > 0 && <figcaption className="mt-1 text-center text-sm text-mute">Eine volle Scheibe steht für {euro(unit)}.</figcaption>}
    </figure>
  )
}
