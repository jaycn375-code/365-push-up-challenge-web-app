import { motion } from 'framer-motion'
import { useState, type ReactNode } from 'react'
import { Arena } from '@/components/cinematics/Arena'
import { GymFilm } from '@/components/cinematics/GymFilm'
import { Logo } from '@/components/shell/Shell'
import { EASE } from '@/components/ui'

const WIDE = { center: [0.74, 0.8] as [number, number], radius: 0.23, rise: 0.42, tilt: 0.24, embers: 24 }
const NARROW = { center: [0.5, 0.88] as [number, number], radius: 0.44, rise: 0.13, tilt: 0.16, embers: 16 }

/** Bühne der Anmeldung: hinten das Studio, davor die Rampe des Jahres, links sofort das Formular. */
export function AuthLayout({ title, intro, children, footer }: { title: string; intro?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  const [wide] = useState(() => matchMedia('(min-width: 1024px)').matches)
  return (
    <div className="relative isolate flex min-h-dvh flex-col overflow-hidden">
      <GymFilm name="gym" eager className="absolute inset-0 -z-30 opacity-70" position="62% 50%" />
      <div aria-hidden className="absolute inset-0 -z-20 bg-[linear-gradient(180deg,rgb(7_6_11/0.72),rgb(7_6_11/0.9))] lg:bg-[linear-gradient(90deg,#07060b_18%,rgb(7_6_11/0.82)_44%,rgb(7_6_11/0.2)_78%),linear-gradient(0deg,#07060b,transparent_38%)]" />
      <Arena className="absolute inset-0 -z-10 size-full max-lg:opacity-60" {...(wide ? WIDE : NARROW)} />
      <header className="wrap flex h-16 shrink-0 items-center lg:h-20"><Logo /></header>
      <main id="inhalt" className="wrap flex flex-1 flex-col pb-8 pt-3 lg:justify-center lg:pb-24">
        <motion.div className="w-full max-w-md max-lg:mx-auto" initial={{ opacity: 0, x: -28 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.8, ease: EASE }}>
          <h1 className="display text-[clamp(2.2rem,9vw,4rem)]">{title}</h1>
          {intro && <div className="mt-3 text-mute lg:text-lg">{intro}</div>}
          <div className="mt-6 lg:mt-8">{children}</div>
          {footer && <div className="mt-4 flex flex-wrap gap-x-6 text-[15px] text-mute">{footer}</div>}
        </motion.div>
      </main>
    </div>
  )
}
export const footLink = 'inline-flex min-h-11 items-center font-semibold text-frost underline decoration-lilac/50 underline-offset-4 transition-colors hover:decoration-white'
