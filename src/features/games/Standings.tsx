import { Share } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ErrorText } from '@/components/shared/common'
import { useAction } from '@/hooks/useAction'
import { exportStandings } from './exportStandings'
import type { Game, Tournament } from '@/domain/models'
import { knockoutPlaces } from '@/domain/formats'
import { swissByes } from '@/domain/swiss'
import { standings } from '@/domain/tournament'
import { roundRobinStandings } from '@/domain/roundRobinPlayoff'

const headers = ['', 'Игрок', 'T', 'W', 'D', 'L', 'Очки']
const legend = 'T — сыгранные партии, W — победы, D — ничьи, L — поражения.'

export function Standings({
  title,
  tournament,
  games,
  player,
}: {
  title?: string
  tournament: Tournament
  games: Game[]
  player: (id: string) => string
}) {
  const action = useAction()
  const rows = tournament.system === 'round-robin'
    ? roundRobinStandings(tournament, games)
    : standings(
        tournament.participants,
        games,
        tournament.status === 'draft' ? [] : swissByes(tournament, games),
      )
  if (tournament.system === 'knockout') {
    const places = knockoutPlaces(tournament, games)
    for (const row of rows) row.place = places.get(row.id)!
    rows.sort((a, b) => a.place - b.place)
  }
  const entries = rows.map((row) => ({
    ...row,
    name: player(row.id),
    score: row.points.toLocaleString('ru'),
  }))
  return (
    <>
      {title && (
        <div className="flex items-center justify-between gap-2">
          <h2>{title}</h2>
          <Button
            variant="ghost"
            className="-mr-4"
            aria-label="Экспортировать таблицу в PNG"
            disabled={action.busy}
            onClick={() => void action.run(() => exportStandings(tournament, headers, entries, legend))}
          >
            <Share className="size-5" />
          </Button>
        </div>
      )}
      <ErrorText text={action.error} />
      <div className="table-scroll">
        <table aria-label={title ?? 'Турнирная таблица'}>
          <thead>
            <tr>
              {headers.map((h) => (
                <th key={h} scope="col">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {entries.map((row) => (
              <tr key={row.id}>
                <td>{row.place}</td>
                <th scope="row">{row.name}</th>
                <td>{row.played}</td>
                <td>{row.wins}</td>
                <td>{row.draws}</td>
                <td>{row.losses}</td>
                <td>
                  <strong>{row.score}</strong>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <small>{legend}</small>
      </div>
    </>
  )
}
