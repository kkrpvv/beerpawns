import {
  requireRule,
  resultSchema,
  validateDraft,
  type Game,
  type Tournament,
  type Result,
} from './models'

export function roundRobin(t: Tournament): Game[] {
  validateDraft(t)
  const players = t.participants
  const games: Game[] = []
  // Orientation on an odd cycle balances colours; an even field omits one vertex.
  const cycle = players.length % 2 ? players.length : players.length + 1
  players.forEach((first, i) => {
    for (let j = i + 1; j < players.length; j++) {
      const firstWhite = j - i <= Math.floor(cycle / 2)
      games.push({
        id: t.id + '/' + i + '-' + j,
        tournamentId: t.id,
        white: firstWhite ? first : players[j],
        black: firstWhite ? players[j] : first,
        status: 'planned',
        board: null,
        result: null,
        startedAt: null,
        finishedAt: null,
      })
    }
  })
  return games
}

export function eligible(games: Game[]) {
  const busy = new Set(
    games.filter((g) => g.status === 'active').flatMap((g) => [g.white, g.black]),
  )
  return games.filter((g) => g.status === 'planned' && !busy.has(g.white) && !busy.has(g.black))
}

export function startGame(
  t: Tournament,
  games: Game[],
  gameId: string,
  board: number,
  swap: boolean,
  now: string,
): Game {
  requireRule(t.status === 'active', 'Сначала начните турнир.')
  requireRule(
    Number.isInteger(board) && board > 0 && board <= t.boards,
    'Выберите существующую доску.',
  )
  requireRule(!games.some((g) => g.status === 'active' && g.board === board), 'Доска уже занята.')
  const game = eligible(games).find((g) => g.id === gameId)
  requireRule(
    game && game.tournamentId === t.id && game.white !== game.black,
    'Партия или один из игроков уже недоступны.',
  )
  requireRule(!game.playoffGame || !swap, 'В плей-офф цвета чередуются автоматически.')
  return {
    ...game,
    white: swap ? game.black : game.white,
    black: swap ? game.white : game.black,
    board,
    status: 'active',
    startedAt: now,
  }
}

export function cancelGame(game: Game): Game {
  requireRule(game.status === 'active', 'Отменить можно только начатую партию.')
  return { ...game, board: null, status: 'planned', startedAt: null }
}

export function recordResult(game: Game, result: Result, now: string): Game {
  requireRule(
    game.status !== 'planned' && resultSchema.safeParse(result).success,
    'Для внесения результата начните партию и выберите исход.',
  )
  return { ...game, status: 'finished', result, finishedAt: game.finishedAt ?? now }
}

export function readyToFinish(games: Game[]) {
  return games.length > 0 && games.every((g) => g.status === 'finished' && g.result !== null)
}

export function standings(players: string[], games: Game[], byes: string[] = []) {
  const rows = new Map(
    players.map((id) => [id, { id, played: 0, wins: 0, draws: 0, losses: 0, points: 0, place: 0 }]),
  )
  for (const game of games) {
    if (game.status !== 'finished' || !game.result) continue
    for (const colour of ['white', 'black'] as const) {
      const row = rows.get(game[colour])!
      row.played++
      if (game.result === 'draw') {
        row.draws++
        row.points += 0.5
      } else if (game.result === colour) {
        row.wins++
        row.points++
      } else row.losses++
    }
  }
  for (const id of byes) rows.get(id)!.points++
  const sorted = [...rows.values()].sort((a, b) => b.points - a.points)
  sorted.forEach((row, i) => {
    row.place = i && sorted[i - 1].points === row.points ? sorted[i - 1].place : i + 1
  })
  return sorted
}
