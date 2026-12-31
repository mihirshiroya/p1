import { ToggleGroup } from '@openuidev/react-ui/ToggleGroup'
import { ToggleItem } from '@openuidev/react-ui/ToggleItem'
import '@openuidev/react-ui/defaults.css'
import '@openuidev/react-ui/styles/toggleGroup.css'
import '@openuidev/react-ui/styles/toggleItem.css'
import '@openuidev/react-ui/styles/iconButton.css'
import type { ReactNode } from 'react'

export function Switcher({
  label,
  choices,
  selected,
  change,
}: {
  label: string
  choices: { name: string; content?: ReactNode }[]
  selected: number
  change: (index: number) => void
}) {
  return (
    <ToggleGroup
      className="switcher"
      type="single"
      aria-label={label}
      value={String(selected)}
      onValueChange={(value) => {
        if (value) change(Number(value))
      }}
    >
      {choices.map(({ name, content }, i) => (
        <ToggleItem value={String(i)} key={name} title={name} aria-label={name}>
          {content ?? name}
        </ToggleItem>
      ))}
    </ToggleGroup>
  )
}
