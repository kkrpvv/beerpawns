import { createContext, useContext } from 'react'
import type { readClub } from '@/db/database'

export type ClubData = Awaited<ReturnType<typeof readClub>>
export const ClubContext = createContext<ClubData | null>(null)
export function useClub() {
  const data = useContext(ClubContext)
  if (!data) throw new Error('Не удалось открыть базу клуба.')
  return data
}
