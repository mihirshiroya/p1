import { Layers, WalletCards, Box, Activity, FileText, CalendarDays, Folder } from 'lucide-react'
import type { Project } from './projects'
const logos = [Layers, WalletCards, Box, Activity, FileText, CalendarDays]
export default function Logo({ p }: { p: Project }) {
  const n = p.id.startsWith('example-') ? Number(p.id.slice(-1)) - 1 : p.name.charCodeAt(0) % 6
  const Icon = logos[n] || Folder
  return (
    <span className={'tile tile' + n}>
      <Icon />
    </span>
  )
}
