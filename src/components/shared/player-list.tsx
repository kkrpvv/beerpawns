import type { ReactNode } from 'react'
import { Search } from 'lucide-react'
import { Input } from '@/components/ui/input'
import type { Player } from '@/domain/models'

const byName = new Intl.Collator('ru')

export function filterPlayers(players: Player[], search: string, archived = false) {
  const query = search.trim().toLocaleLowerCase('ru')
  return players
    .filter((player) => player.archived === archived && player.name.toLocaleLowerCase('ru').includes(query))
    .sort((a, b) => byName.compare(a.name, b.name))
}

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
  const initials = name.trim().split(/\s+/, 2)
    .map((word) => [...word][0] ?? '')
    .join('')
    .toLocaleUpperCase('ru')

  return (
    <>
      <span className="avatar" aria-hidden="true">{initials}</span>
      <strong className="grow">{name}</strong>
      {children}
    </>
  )
}
