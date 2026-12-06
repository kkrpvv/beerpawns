import type { ReactNode } from 'react'
import { Search } from 'lucide-react'
import { Input } from '@/components/ui/input'

export function PlayerSearch({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <div className="search">
      <Search size={18} aria-hidden="true" />
      <Input
        aria-label="Поиск"
        placeholder="Поиск..."
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  )
}

export function PlayerRowContent({ name, children }: { name: string; children: ReactNode }) {
  return (
    <>
      <span className="avatar" aria-hidden="true">{name.slice(0, 1)}</span>
      <strong className="grow">{name}</strong>
      {children}
    </>
  )
}
