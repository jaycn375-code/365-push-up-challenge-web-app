import { Check, Circle, CircleSlash2, type LucideIcon } from 'lucide-react'
import type { Penalty, PenaltyStatus } from '@/api/types'
import { cx } from '@/components/ui'

const STYLE: Record<PenaltyStatus, { label: string; icon: LucideIcon; chip: string }> = {
  open: { label: 'Offen', icon: Circle, chip: 'border-wait/45 bg-wait/12 text-wait' },
  paid: { label: 'Bezahlt', icon: Check, chip: 'border-go/45 bg-go/12 text-go' },
  waived: { label: 'Erlassen', icon: CircleSlash2, chip: 'border-line bg-white/3 text-mute' },
}
export const REASON_LABEL: Record<Penalty['reason'], string> = { missing_video: 'Kein Video eingereicht', rejected_video: 'Video abgelehnt', missed_week: 'Zuschlag: 7 Tage am Stück ohne Video' }
export function PenaltyBadge({ status }: { status: PenaltyStatus }) {
  const { label, icon: Icon, chip } = STYLE[status]
  return <span className={cx('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-[13px] font-semibold', chip)}><Icon className="size-3.5" aria-hidden />{label}</span>
}
