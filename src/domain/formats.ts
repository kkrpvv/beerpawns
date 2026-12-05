import { type Game, type Tournament, requireRule } from './models'
import { readyToFinish, roundRobin } from './tournament'
import { swissPairs } from './swiss'
import { playoffDecision, playoffGames, playoffLeaders } from './roundRobinPlayoff'

export function roundCount(t: Tournament) {
  return t.system === 'swiss' ? t.swissRounds! : Math.ceil(Math.log2(t.participants.length))
}
export function currentRound(games: Game[]) {
  return games.reduce((max, g) => Math.max(max, g.round ?? 0), 0)
}
export function isComplete(t: Tournament, games: Game[]) {
  if (!readyToFinish(games)) return false
  if (t.system !== 'round-robin') return currentRound(games) === roundCount(t)
  return !playoffLeaders(t, games).length || Boolean(playoffDecision(playoffGames(games)))
}
export function makeGame(
  t: Tournament,
  round: number,
  slot: number,
  white: string,
  black: string,
  attempt = 1,
): Game {
  return {
    id: [t.id, round, slot, attempt].join('/'),
    tournamentId: t.id,
    round,
    slot,
    attempt,
    white,
    black,
    status: 'planned',
    board: null,
    result: null,
    startedAt: null,
    finishedAt: null,
  }
}
export function winner(g?: Game) {
  return g?.result === 'white' ? g.white : g?.result === 'black' ? g.black : undefined
}
export function bracketSeats(t: Tournament, games: Game[], round: number): (string | undefined)[] {
  let seeds = [1, 2]
  while (seeds.length < t.participants.length) {
    const sum = seeds.length * 2 + 1
    seeds = seeds.flatMap((seed) => [seed, sum - seed])
  }
  let seats: (string | undefined)[] = seeds.map((seed) => t.participants[seed - 1])
  for (let r = 1; r < round; r++) {
    const victors = new Map(
      games.filter((g) => g.round === r && winner(g)).map((g) => [g.slot, winner(g)]),
    )
    const next: (string | undefined)[] = []
    for (let i = 0; i < seats.length; i += 2)
      next.push(seats[i] && seats[i + 1] ? victors.get(i / 2) : (seats[i] ?? seats[i + 1]))
    seats = next
  }
  return seats
}

export function generateRound(t: Tournament, games: Game[]) {
  if (t.system === 'round-robin') {
    requireRule(!games.length, 'Календарь уже создан.')
    return roundRobin(t)
  }
  const round = currentRound(games) + 1
  requireRule(
    round <= roundCount(t) && (!games.length || readyToFinish(games)),
    'Сначала завершите все партии текущего тура.',
  )
  if (t.system === 'swiss')
    return swissPairs(t, games).map(([a, b], i) => makeGame(t, round, i, a, b))
  const seats = bracketSeats(t, games, round)
  const next: Game[] = []
  for (let i = 0; i < seats.length; i += 2) {
    const a = seats[i],
      b = seats[i + 1]
    if (a && b) next.push(makeGame(t, round, i / 2, a, b))
  }
  return next
}

export function knockoutPlaces(t: Tournament, games: Game[]) {
  const places = new Map(t.participants.map((id) => [id, 1]))
  for (const g of games) {
    const victor = winner(g)
    if (victor)
      places.set(victor === g.white ? g.black : g.white, 2 ** (roundCount(t) - g.round!) + 1)
  }
  return places
}

export function stageName(t: Tournament, round: number) {
  if (t.system === 'knockout') {
    const left = roundCount(t) - round
    if (left === 0) return 'Финал'
    if (left === 1) return 'Полуфинал'
    if (left === 2) return 'Четвертьфинал'
    return '1/' + 2 ** left + ' финала'
  }
  return 'Тур ' + round
}
