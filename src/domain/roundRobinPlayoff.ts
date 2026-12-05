import { requireRule, type Game, type Tournament } from './models'
import { readyToFinish, standings } from './tournament'

export function playoffGames(games: Game[]) {
  return games
    .filter((game) => game.playoffGame !== undefined)
    .sort((a, b) => a.playoffGame! - b.playoffGame!)
}

export function roundRobinStandings(t: Tournament, games: Game[]) {
  const rows = standings(
    t.participants,
    games.filter((game) => !game.playoffGame),
  )
  const decision = playoffDecision(playoffGames(games))
  if (!decision) return rows
  for (const row of rows) {
    if (row.place === 1 && row.id !== decision.winner) row.place = 2
  }
  return rows.sort((a, b) => a.place - b.place)
}

export function playoffLeaders(t: Tournament, games: Game[]) {
  if (t.system !== 'round-robin' || !t.playoffForFirst) return []
  const regular = games.filter((game) => game.playoffGame === undefined)
  if (!readyToFinish(regular)) return []
  const leaders = standings(t.participants, regular).filter((row) => row.place === 1)
  return leaders.length === 2 ? leaders.map((row) => row.id) : []
}

export function playoffDecision(series: Game[]) {
  const [first, second] = series
  if (!first?.result || !second?.result) return

  // The opening match lasts two games even if the first game is decisive.
  const balance = [first, second].reduce((sum, game) => {
    if (game.result === 'draw') return sum
    const winner = game.result === 'white' ? game.white : game.black
    return sum + (winner === first.white ? 1 : -1)
  }, 0)
  if (balance !== 0) return { winner: balance > 0 ? first.white : first.black, gamesPlayed: 2 }

  const decisive = series
    .slice(2)
    .find((game) => game.result === 'white' || game.result === 'black')
  if (decisive)
    return {
      winner: decisive.result === 'white' ? decisive.white : decisive.black,
      gamesPlayed: decisive.playoffGame!,
    }
}

export function nextPlayoffGame(previous: Game) {
  const number = (previous.playoffGame ?? 0) + 1
  return {
    id: previous.tournamentId + '/playoff/' + number,
    tournamentId: previous.tournamentId,
    playoffGame: number,
    white: previous.black,
    black: previous.white,
    board: null,
    status: 'planned',
    result: null,
    startedAt: null,
    finishedAt: null,
  } satisfies Game
}

export function firstPlayoffGame(t: Tournament, games: Game[]) {
  const [a, b] = playoffLeaders(t, games)
  requireRule(
    t.status === 'active' && !playoffGames(games).length && a && b,
    'Плей-офф доступен после завершения основного этапа при равенстве двух лидеров.',
  )
  const meeting = games.find(
    (game) => (game.white === a && game.black === b) || (game.white === b && game.black === a),
  )
  requireRule(meeting, 'Не найдена партия лидеров в основном турнире.')
  return nextPlayoffGame(meeting)
}
