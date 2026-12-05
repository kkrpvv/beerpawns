import { requireRule, type Game, type Tournament } from './models'
import { bracketSeats, currentRound, roundCount } from './formats'
import { readyToFinish } from './tournament'
import { swissByes, validateSwissCalendar } from './swiss'
import {
  firstPlayoffGame,
  nextPlayoffGame,
  playoffDecision,
  playoffGames,
} from './roundRobinPlayoff'

export function validateSchedule(t: Tournament, games: Game[]) {
  const valid = (condition: unknown) =>
    requireRule(condition, 'Расписание не соответствует системе турнира.')
  const playoff = playoffGames(games)
  const regular = games.filter((game) => game.playoffGame === undefined)
  if (t.system !== 'knockout') {
    valid(
      new Set(regular.map((g) => JSON.stringify([g.white, g.black].sort()))).size ===
        regular.length,
    )
  }
  if (t.system === 'round-robin') {
    valid(
      games.every((g) => g.round === undefined && g.slot === undefined && g.attempt === undefined),
    )
    valid(regular.length === (t.participants.length * (t.participants.length - 1)) / 2)
    if (playoff.length) {
      valid(t.status !== 'draft')
      let expected = firstPlayoffGame({ ...t, status: 'active' }, regular)
      const lastMainResult = regular.reduce(
        (latest, g) => (g.finishedAt && g.finishedAt > latest ? g.finishedAt : latest),
        '',
      )
      playoff.forEach((g, index) => {
        valid(
          g.id === expected.id &&
            g.playoffGame === expected.playoffGame &&
            g.white === expected.white &&
            g.black === expected.black,
        )
        const previous = playoff[index - 1]
        valid(!previous || previous.status === 'finished')
        valid(!g.startedAt || g.startedAt >= (previous?.finishedAt ?? lastMainResult))
        expected = nextPlayoffGame(g)
      })
      const decision = playoffDecision(playoff)
      valid(
        decision ? decision.gamesPlayed === playoff.length : playoff.at(-1)!.status !== 'finished',
      )
    }
    return
  }
  valid(!playoff.length)
  const last = currentRound(games)
  valid(last >= 1 && last <= roundCount(t) && (t.status !== 'draft' || last === 1))
  valid(
    games.every(
      (g) =>
        g.round &&
        g.slot !== undefined &&
        g.attempt &&
        g.id === [t.id, g.round, g.slot, g.attempt].join('/'),
    ),
  )
  for (let round = 1; round <= last; round++) {
    const stage = games.filter((g) => g.round === round)
    valid(stage.length && (round === last || readyToFinish(stage)))
    if (t.system === 'swiss') {
      valid(stage.length === Math.floor(t.participants.length / 2))
      valid(stage.every((g) => g.attempt === 1 && g.slot! < stage.length))
      valid(new Set(stage.map((g) => g.slot)).size === stage.length)
      valid(new Set(stage.flatMap((g) => [g.white, g.black])).size === 2 * stage.length)
    } else {
      const seats = bracketSeats(t, games, round)
      valid(stage.every((g) => g.slot! < seats.length / 2))
      for (let i = 0; i < seats.length; i += 2) {
        const a = seats[i],
          b = seats[i + 1]
        const duel = stage.filter((g) => g.slot === i / 2).sort((a, b) => a.attempt! - b.attempt!)
        if (!a || !b) {
          valid(!duel.length)
          continue
        }
        valid(
          duel.length &&
            duel.every(
              (g, j) =>
                g.attempt === j + 1 &&
                [g.white, g.black].includes(a) &&
                [g.white, g.black].includes(b) &&
                (j === duel.length - 1
                  ? g.result !== 'draw'
                  : g.status === 'finished' && g.result === 'draw'),
            ),
        )
      }
    }
  }
  if (t.system === 'swiss') {
    const byes = swissByes(t, games)
    valid(new Set(byes).size === byes.length)
    validateSwissCalendar(t, games)
  }
}
