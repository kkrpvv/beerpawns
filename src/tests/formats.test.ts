import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { beforeEach, afterEach, expect, it } from 'vitest'
import {
  type Draft,
  type Game,
  type Tournament,
  maxSwissRounds,
  validateDraft,
} from '@/domain/models'
import {
  bracketSeats,
  currentRound,
  generateRound,
  isComplete,
  knockoutPlaces,
  roundCount,
  winner,
} from '@/domain/formats'
import { swissByes } from '@/domain/swiss'
import { standings } from '@/domain/tournament'
import { validateSchedule } from '@/domain/validateSchedule'
import {
  addPlayer,
  advanceRound,
  assign,
  beginTournament,
  changeGame,
  createTournament,
  finishTournament,
} from '@/db/actions'
import { ClubDatabase, db } from '@/db/database'
import { exportBackup, restoreBackup, validateBackup } from '@/db/backup'

const now = '2026-01-01T10:00:00.000Z'
function fixture(system: Draft['system'], count: number, rounds?: number): Tournament {
  return {
    id: 'club',
    name: 'Клуб',
    participants: Array.from({ length: count }, (_, i) => String(i)),
    boards: 2,
    date: '2026-01-01',
    system,
    ...(system === 'swiss' ? { swissRounds: rounds } : {}),
    createdAt: now,
    startedAt: now,
    finishedAt: null,
    status: 'active',
  }
}

it.each([2, 3, 4, 5, 6, 7, 8, 9, 10, 15, 16])(
  'полностью проводит швейцарский турнир с %i участниками',
  (count) => {
    for (const rounds of new Set([1, Math.ceil(Math.log2(count)), maxSwissRounds(count)])) {
      const t = fixture('swiss', count, rounds)
      const games: Game[] = []
      for (let r = 1; r <= rounds; r++) {
        expect(isComplete(t, games)).toBe(false)
        const next = generateRound(t, games)
        expect(generateRound(t, [...games].reverse())).toEqual(next)
        expect(next.length).toBe(Math.floor(count / 2))
        expect(new Set(next.flatMap((g) => [g.white, g.black])).size).toBe(next.length * 2)
        next.forEach((g, i) =>
          games.push({
            ...g,
            board: 1,
            status: 'finished',
            result: (['black', 'white', 'draw'] as const)[(i + r) % 3],
            startedAt: now,
            finishedAt: now,
          }),
        )
        validateSchedule(t, games)
        const byes = swissByes(t, games)
        expect(byes.length).toBe((count % 2) * r)
        expect(new Set(byes).size).toBe(byes.length)
        expect(
          standings(t.participants, games, byes).reduce((sum, row) => sum + row.points, 0),
        ).toBe(games.length + byes.length)
      }
      expect(isComplete(t, games)).toBe(true)
      expect(() => generateRound(t, games)).toThrow()
    }
  },
)
it('сводит победителей и проигравших первого тура в отдельные пары', () => {
  const t = fixture('swiss', 8, 3)
  const first = generateRound(t, []).map((g) => ({
    ...g,
    status: 'finished' as const,
    result: 'white' as const,
    board: 1,
    startedAt: now,
    finishedAt: now,
  }))
  const winners = new Set(first.map((g) => g.white))
  expect(generateRound(t, first).every((g) => winners.has(g.white) === winners.has(g.black))).toBe(
    true,
  )
  expect(() => validateDraft({ ...t, swissRounds: 8 })).toThrow()
  expect(() => validateDraft({ ...t, swissRounds: 0 })).toThrow()
})

it.each([2, 3, 4, 5, 6, 7, 8, 9, 16, 17])(
  'проводит олимпийскую сетку с %i участниками',
  (count) => {
    const t = fixture('knockout', count)
    const games: Game[] = []
    for (let round = 1; round <= roundCount(t); round++) {
      expect(isComplete(t, games)).toBe(false)
      const next = generateRound(t, games)
      next.forEach((g) =>
        games.push({
          ...g,
          status: 'finished',
          result: 'black',
          board: 1,
          startedAt: now,
          finishedAt: now,
        }),
      )
      validateSchedule(t, games)
    }
    expect(isComplete(t, games)).toBe(true)
    expect(games.length).toBe(count - 1)
    expect(bracketSeats(t, games, roundCount(t) + 1)).toEqual([winner(games.at(-1))])
    expect([...knockoutPlaces(t, games)].filter(([, place]) => place === 1)).toEqual([
      [winner(games.at(-1)), 1],
    ])
  },
)

beforeEach(async () => {
  await db.open()
})
afterEach(async () => {
  await db.delete()
})
async function club(system: Draft['system'], count: number) {
  const players = await Promise.all(
    Array.from({ length: count }, (_, i) => addPlayer('Игрок ' + i)),
  )
  const t = fixture(system, count, 2)
  const id = await createTournament({ ...t, participants: players })
  await beginTournament(id)
  return id
}
async function play(g: Game, result: 'white' | 'black' | 'draw') {
  await assign(g.tournamentId, g.id, 1, false)
  await changeGame((await db.games.get(g.id))!, result)
  return (await db.games.get(g.id))!
}
it('сохраняет переигровки, победителя и запись финала после восстановления', async () => {
  const id = await club('knockout', 3)
  const initial = (await db.games.toArray())[0]
  await expect(advanceRound(id, 1)).rejects.toThrow()
  const draw = await play(initial, 'draw')
  let replay = (await db.games.toArray()).find((g) => g.attempt === 2)!
  expect([replay.white, replay.black]).toEqual([draw.black, draw.white])
  await changeGame(draw, 'white')
  expect(await db.games.count()).toBe(1)
  await changeGame((await db.games.get(draw.id))!, 'draw')
  await play(replay, 'draw')
  await expect(changeGame(draw, 'black')).rejects.toThrow()
  replay = (await db.games.toArray()).find((g) => g.attempt === 3)!
  const decisive = await play(replay, 'black')
  await expect(finishTournament(id)).rejects.toThrow()
  const tasks = await Promise.allSettled([advanceRound(id, 1), advanceRound(id, 1)])
  expect(tasks.filter((t) => t.status === 'fulfilled')).toHaveLength(1)
  await changeGame(decisive, 'white')
  const final = (await db.games.toArray()).find((g) => g.round === 2)!
  expect([final.white, final.black]).toContain(decisive.white)
  await play(final, 'black')
  await expect(changeGame((await db.games.get(decisive.id))!, 'black')).rejects.toThrow()
  await finishTournament(id)
  const backup = await exportBackup()
  await restoreBackup(backup)
  expect(currentRound((await exportBackup()).games)).toBe(2)
  expect(() =>
    validateBackup({ ...backup, games: backup.games.filter((g) => g.id !== replay.id) }),
  ).toThrow()
  await expect(changeGame((await db.games.get(final.id))!, 'draw')).rejects.toThrow()
})

it('сохраняет опубликованные швейцарские пары после исправления результата', async () => {
  const id = await club('swiss', 5)
  let first: Game | undefined
  for (const g of await db.games.toArray()) {
    const saved = await play(g, 'white')
    first ??= saved
  }
  await expect(finishTournament(id)).rejects.toThrow()
  await advanceRound(id, 1)
  const before = await db.games.where('[tournamentId+round]').equals([id, 2]).toArray()
  await changeGame(first!, 'black')
  expect(await db.games.where('[tournamentId+round]').equals([id, 2]).toArray()).toEqual(before)
  for (const g of before) await play(g, 'draw')
  await finishTournament(id)
  const backup = await exportBackup()
  await restoreBackup(backup)
  const missing = { ...backup, games: backup.games.filter((g) => g.round === 1) }
  expect(() => validateBackup(missing)).toThrow()
})

it('обновляет существующую IndexedDB v1 и восстанавливает старую JSON-копию', async () => {
  const legacy = new Dexie('upgrade-club')
  legacy
    .version(1)
    .stores({
      players: 'id',
      tournaments: 'id, date, status, *participants',
      games: 'id, tournamentId, status',
      settings: 'key',
    })
  const t = fixture('round-robin', 2)
  const games = generateRound(t, [])
  const players = t.participants.map((id) => ({
    id,
    name: id,
    createdAt: now,
    updatedAt: now,
    archived: false,
  }))
  await legacy.table('players').bulkAdd(players)
  await legacy.table('tournaments').add(t)
  await legacy.table('games').bulkAdd(games)
  const settings = [{ key: 'theme', value: 'system' }]
  await legacy.table('settings').bulkAdd(settings)
  legacy.close()
  const upgraded = new ClubDatabase('upgrade-club')
  try {
    expect(await upgraded.games.toArray()).toEqual(games)
    expect(upgraded.tables.map((table) => table.name)).not.toContain('settings')
    const exported = await exportBackup(upgraded)
    expect(exported.settings).toEqual([])
    const old = { ...exported, formatVersion: 1, settings }
    await restoreBackup(old)
    expect((await exportBackup()).tournaments).toEqual([t])
    expect((await exportBackup()).settings).toEqual([])
  } finally {
    await upgraded.delete()
  }
})
