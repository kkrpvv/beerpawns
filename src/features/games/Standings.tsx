import type { Game, Tournament } from '@/domain/models'
import { knockoutPlaces } from '@/domain/formats'
import { swissByes } from '@/domain/swiss'
import { standings } from '@/domain/tournament'
import { roundRobinStandings } from '@/domain/roundRobinPlayoff'

export function Standings({
  tournament,
  games,
  player,
}: {
  tournament: Tournament
  games: Game[]
  player: (id: string) => string
}) {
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
  return (
    <div className="table-scroll">
      <table aria-label="Турнирная таблица">
        <thead>
          <tr>
            {['', 'Игрок', 'T', 'W', 'D', 'L', 'Очки'].map((h) => (
              <th key={h} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td>{row.place}</td>
              <th scope="row">{player(row.id)}</th>
              <td>{row.played}</td>
              <td>{row.wins}</td>
              <td>{row.draws}</td>
              <td>{row.losses}</td>
              <td>
                <strong>{row.points.toLocaleString('ru')}</strong>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <small>T — сыгранные партии, W — победы, D — ничьи, L — поражения.</small>
    </div>
  )
}
