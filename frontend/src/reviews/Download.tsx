import { Download as DownloadIcon } from 'lucide-react'
import type { ReactNode } from 'react'

export function Download({ file, text, children }: { file: string, text: string, children: ReactNode }) {
  function save() {
    const link = document.createElement('a')
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    link.href = url
    link.download = file
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return <button className="btn" type="button" onClick={save}><DownloadIcon size={15} />{children}</button>
}
