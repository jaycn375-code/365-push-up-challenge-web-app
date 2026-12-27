import { useEffect, useState } from 'react'
import { demoControl, type Scene } from '@/api/demo'
import { cx } from '@/components/ui'
import { useApp } from '@/state/app'

const SCENES: [Scene, string][] = [['before', 'Vor dem Start'], ['mid', 'Tag 47'], ['final', 'Tag 365']]
/** Nur im Demo-Build: springt durch das Jahr. */
export default function DemoBar() {
  const { refresh } = useApp()
  const [scene, setScene] = useState(demoControl.scene)
  useEffect(() => demoControl.onScene(() => { setScene(demoControl.scene); void refresh() }), [refresh])
  return (
    <aside aria-label="Demo-Steuerung" className="relative z-50 border-b border-lilac/20 bg-[#1b1030]">
      <div className="wrap flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-1.5 text-[13px]">
        <span className="text-frost">Demo mit erfundenen Daten</span>
        <div className="flex gap-1">{SCENES.map(([s, label]) => <button key={s} type="button" aria-pressed={scene === s} onClick={() => demoControl.setScene(s)} className={cx('min-h-9 rounded-lg px-3 font-semibold transition-colors', scene === s ? 'bg-violet text-white' : 'text-mute hover:text-ink')}>{label}</button>)}</div>
      </div>
    </aside>
  )
}
