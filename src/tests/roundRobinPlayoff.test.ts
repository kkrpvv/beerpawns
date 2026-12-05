import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, it } from 'vitest'
import {
  addPlayer,
  assign,
  beginFirstPlacePlayoff,
  beginTournament,
  changeGame,
  createTournament,
  finishTournament,
} from '@/db/actions'
import { exportBackup, restoreBackup, validateBackup } from '@/db/backup'
import { db } from '@/db/database'
import type { Game, Result } from '@/domain/models'
import { playoffGames, roundRobinStandings } from '@/domain/roundRobinPlayoff'

beforeEach(async () => {
  await db.open()
})
afterEach(async () => {
  await db.delete()
})

async function setup(enabled: boolean, count = 2) {
  const participants = await Promise.all(
    Array.from({ length: count }, (_, i) => addPlayer('Участник ' + (i + 1))),
  )
  const id = await createTournament({
    name: 'Проверка',
    date: '2026-03-01',
    participants,
    boards: 1,
    system: 'round-robin',
    ...(enabled ? { playoffForFirst: true } : {}),
  })
  await beginTournament(id)
  return { id, participants, games: await db.games.where({ tournamentId: id }).toArray() }
}

async function submit(game: Game, result: Result) {
  await assign(game.tournamentId, game.id, 1, false)
  await changeGame((await db.games.get(game.id))!, result)
  return (await db.games.get(game.id))!
}

async function series(id: string) {
  return playoffGames(await db.games.where({ tournamentId: id }).toArray())
}

it.each([
  { enabled: false, count: 2, result: 'draw' },
  { enabled: true, count: 3, result: 'draw' },
  { enabled: true, count: 2, result: 'white' },
] as const)(
  'позволяет завершить без плей-офф при $enabled / $count / $result',
  async ({ enabled, count, result }) => {
    const { id, games } = await setup(enabled, count)
    for (const game of games) await submit(game, result)
    await expect(beginFirstPlacePlayoff(id)).rejects.toThrow()
    await finishTournament(id)
    expect(await series(id)).toEqual([])
  },
)

it('проводит две партии со сменой цветов и определяет победителя без изменений основной статистики', async () => {
  const { id, games, participants } = await setup(true, 3)
  const [a, b, outsider] = participants
  await expect(beginFirstPlacePlayoff(id)).rejects.toThrow()
  for (const game of games) {
    const result = game.white === outsider ? 'black' : game.black === outsider ? 'white' : 'draw'
    await submit(game, result)
  }
  await expect(finishTournament(id)).rejects.toThrow()
  const race = await Promise.allSettled([beginFirstPlacePlayoff(id), beginFirstPlacePlayoff(id)])
  expect(race.filter((attempt) => attempt.status === 'fulfilled')).toHaveLength(1)
  const first = (await series(id))[0]
  const meeting = games.find(
    (game) => [game.white, game.black].includes(a) && [game.white, game.black].includes(b),
  )!
  expect([first.white, first.black]).toEqual([meeting.black, meeting.white])
  await expect(assign(id, first.id, 1, true)).rejects.toThrow(/цвета/)
  await submit(first, 'white')
  const second = (await series(id))[1]
  expect([second.white, second.black]).toEqual([first.black, first.white])
  await expect(finishTournament(id)).rejects.toThrow()
  await submit(second, 'draw')
  expect(await series(id)).toHaveLength(2)
  await finishTournament(id)
  const snapshot = await exportBackup()
  expect(snapshot.formatVersion).toBe(3)
  expect(
    roundRobinStandings(snapshot.tournaments[0], snapshot.games).map((row) => [
      row.id,
      row.place,
      row.points,
      row.played,
    ]),
  ).toEqual([
    [first.white, 1, 1.5, 2],
    [first.black, 2, 1.5, 2],
    [outsider, 3, 0, 2],
  ])
})

it('продолжает после счета 1:1, восстанавливает серию и проверяет исправления', async () => {
  const { id, games } = await setup(true)
  const mainResult = await submit(games[0], 'draw')
  await beginFirstPlacePlayoff(id)
  const first = await submit((await series(id))[0], 'white')
  const second = await submit((await series(id))[1], 'white')
  const snapshot = await exportBackup()
  expect(() => validateBackup({ ...snapshot, formatVersion: 2 })).toThrow()
  expect(() =>
    validateBackup({ ...snapshot, games: snapshot.games.filter((game) => game.playoffGame !== 3) }),
  ).toThrow()
  expect(() =>
    validateBackup({
      ...snapshot,
      games: snapshot.games.map((game) =>
        game.playoffGame === 3 ? { ...game, white: game.black, black: game.white } : game,
      ),
    }),
  ).toThrow()
  await restoreBackup(JSON.parse(JSON.stringify(snapshot)))
  const third = (await series(id))[2]
  expect([third.white, third.black]).toEqual([first.white, first.black])
  await expect(changeGame(mainResult, 'white')).rejects.toThrow(/состав/)

  await changeGame(second, 'draw')
  expect(await series(id)).toHaveLength(2)
  await changeGame((await db.games.get(second.id))!, 'white')
  await submit(third, 'draw')
  const next = (await series(id))[3]
  expect([next.white, next.black]).toEqual([third.black, third.white])
  await expect(changeGame(first, 'draw')).rejects.toThrow(/уже началась/)
  const decisive = await submit(next, 'black')
  expect(await series(id)).toHaveLength(4)
  await finishTournament(id)
  await expect(changeGame(decisive, 'draw')).rejects.toThrow(/завершен/)
  expect(validateBackup(await exportBackup()).games).toHaveLength(5)
})
