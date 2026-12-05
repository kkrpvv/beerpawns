import type { Game, Tournament } from '@/domain/models'
import { bracketSeats, currentRound, stageName, winner } from '@/domain/formats'
import { swissByes } from '@/domain/swiss'
import { Panel } from '@/components/shared/common'
import { scores } from './GameSheets'

export function Rounds({
    t,
    games,
    player,
}: {
    t: Tournament
    games: Game[]
    player: (id: string) => string
}) {
    const count = currentRound(games)
    return (
        <Panel title={t.system === 'knockout' ? 'Турнирная сетка' : 'Жеребьевка по турам'}>
            {Array.from({ length: count }, (_, i) => {
                const round = i + 1
                const matches = games
                    .filter((g) => g.round === round)
                    .sort((a, b) => a.slot! - b.slot! || a.attempt! - b.attempt!)
                const seats = t.system === 'knockout' ? bracketSeats(t, games, round) : []
                const byes =
                    t.system === 'swiss'
                        ? swissByes(t, matches)
                        : seats.filter((id, i): id is string => !!id && !seats[i ^ 1])
                return (
                    <details key={round} open={round === count}>
                        <summary>{stageName(t, round)}</summary>
                        {matches.map((g) => (
                            <div className="list-row" key={g.id}>
                                <div className="grow">
                                    <strong>
                                        {player(g.white)} — {player(g.black)}
                                    </strong>
                                    <small>
                                        {g.attempt! > 1 ? 'Переигровка ' + (g.attempt! - 1) + ' · ' : ''}
                                        {g.result
                                            ? scores[g.result]
                                            : g.status === 'active'
                                                ? 'На доске ' + g.board
                                                : 'Запланирована'}
                                        {t.system === 'knockout' && winner(g)
                                            ? ' · Победитель: ' + player(winner(g)!)
                                            : ''}
                                    </small>
                                </div>
                            </div>
                        ))}
                        {byes.map((id) => (
                            <p key={id}>
                                {player(id)} ·{' '}
                                {t.system === 'swiss' ? 'Пропуск тура (+1 очко)' : 'Проходит без игры'}
                            </p>
                        ))}
                    </details>
                )
            })}
        </Panel>
    )
}
