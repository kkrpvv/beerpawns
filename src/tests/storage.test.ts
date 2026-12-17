import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { db, ClubDatabase } from '@/db/database'
import {
    addPlayer,
    assign,
    beginTournament,
    changeGame,
    createTournament,
    editPlayer,
    editTournament,
    finishTournament,
} from '@/db/actions'
import { type Backup, exportBackup, restoreBackup, validateBackup } from '@/db/backup'

beforeEach(async () => {
    await db.open()
})
afterEach(async () => {
    await db.delete()
})
async function fixture(count = 3) {
    const ids = await Promise.all(Array.from({ length: count }, (_, i) => addPlayer('Участник ' + i)))
    const draft = {
        name: 'Клуб',
        participants: ids,
        boards: 2,
        date: '2026-01-16',
        system: 'round-robin' as const,
    }
    const id = await createTournament(draft)
    await beginTournament(id)
    const games = await db.games.where({ tournamentId: id }).toArray()
    return { id, games, ids, draft }
}

it('сохраняет активную партию при закрытии БД и полностью восстанавливает копию', async () => {
    const { id, games } = await fixture(2)
    await assign(id, games[0].id, 1, true)
    const copy = await exportBackup()
    db.close()
    await db.open()
    expect((await exportBackup()).games).toEqual(copy.games)
    const other = new ClubDatabase('restored-club')
    try {
        await restoreBackup(JSON.parse(JSON.stringify(copy)), other)
        expect(await exportBackup(other)).toEqual({ ...copy, exportedAt: expect.any(String) })
    } finally {
        await other.delete()
    }
    await expect(finishTournament(id)).rejects.toThrow()
    await changeGame(copy.games[0], 'white')
    await finishTournament(id)
    await expect(changeGame(copy.games[0], 'draw')).rejects.toThrow(/изменилось/)
    await changeGame((await db.games.get(games[0].id))!, 'draw')
    expect(validateBackup(await exportBackup()).tournaments[0].status).toBe('finished')
    expect(await db.games.count()).toBe(1)
})

it('проверяет текущую занятость внутри транзакции при одновременных запросах', async () => {
    const { id, games, draft } = await fixture()
    const attempts = await Promise.allSettled([
        assign(id, games[0].id, 1, false),
        assign(id, games[1].id, 2, false),
    ])
    expect(attempts.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    const secondId = await createTournament(draft)
    await beginTournament(secondId)
    const secondGames = await db.games.where({ tournamentId: secondId }).toArray()
    await expect(assign(secondId, secondGames[0].id, 1, false)).rejects.toThrow()
    expect(await db.games.where({ status: 'active' }).count()).toBe(1)
})

it('архивирует без потери истории и проверяет ввод до создания турнира', async () => {
    const { draft, id, ids } = await fixture()
    await editPlayer(ids[0], { archived: true })
    await expect(createTournament(draft)).rejects.toThrow()
    expect((await db.tournaments.get(id))?.participants).toContain(ids[0])
    await editPlayer(ids[0], { archived: false })
    for (const input of [
        { boards: 0 },
        { boards: 1.5 },
        { name: '  ' },
        { date: '2026-02-31' },
        { participants: [ids[0]] },
        { participants: [ids[0], ids[0]] },
    ])
        await expect(createTournament({ ...draft, ...input })).rejects.toThrow()
    expect(await db.tournaments.count()).toBe(1)
    await expect(createTournament(draft)).resolves.toBeTruthy()
})

it('переименовывает турнир и сохраняет архив, статус и партии при переносе', async () => {
    const { id, games, draft } = await fixture(2)
    const draftId = await createTournament(draft)
    await editTournament(draftId, { archived: true })
    await expect(beginTournament(draftId)).rejects.toThrow(/архива/)
    await expect(editTournament(id, { name: '  ' })).rejects.toThrow(/название/)
    await editTournament(id, { name: '  Кубок  ' })
    await assign(id, games[0].id, 1, false)
    await expect(editTournament(id, { archived: true })).rejects.toThrow(/освободите/)
    const active = (await db.games.get(games[0].id))!
    await changeGame(active, 'white')
    await finishTournament(id)
    await editTournament(id, { archived: true })
    const copy = await exportBackup()
    expect(copy.formatVersion).toBe(4)
    await expect(restoreBackup({ ...copy, formatVersion: 3 })).rejects.toThrow(/формат/)
    await restoreBackup(copy)
    expect(await db.tournaments.get(id)).toMatchObject({ name: 'Кубок', archived: true, status: 'finished' })
    await editTournament(id, { archived: false })
    expect(await db.tournaments.get(id)).toMatchObject({ archived: false, status: 'finished' })
    expect((await exportBackup()).games).toEqual(copy.games)
})

it('при одновременном запуске партии и архивировании выполняет только одно действие', async () => {
    const { id, games } = await fixture(2)
    const results = await Promise.allSettled([
        editTournament(id, { archived: true }),
        assign(id, games[0].id, 1, false),
    ])
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1)
    validateBackup(await exportBackup())
})

const corruptions: [string, (data: Backup) => unknown][] = [
    ['версия', (data) => ({ ...data, formatVersion: 5 })],
    ['тип поля', (data) => ({ ...data, players: [{ ...data.players[0], archived: 'false' }] })],
    ['обязательные поля', (data) => ({ ...data, tournaments: [{}] })],
    ['дубли ID', (data) => ({ ...data, players: [...data.players, data.players[0]] })],
    ['недостающий игрок', (data) => ({ ...data, players: [] })],
    ['недостающий турнир', (data) => ({ ...data, tournaments: [] })],
    ['неполный календарь', (data) => ({ ...data, games: data.games.slice(1) })],
    [
        'повтор пары',
        (data) => ({
            ...data,
            games: data.games.map((g, i) => (i === 1 ? { ...data.games[0], id: g.id } : g)),
        }),
    ],
    [
        'игра с собой',
        (data) => ({ ...data, games: data.games.map((g) => ({ ...g, white: g.black })) }),
    ],
    [
        'доска вне диапазона',
        (data) => ({ ...data, games: data.games.map((g) => ({ ...g, board: 100 })) }),
    ],
    [
        'дважды занятые игроки',
        (data) => ({
            ...data,
            games: data.games.map((g) => ({
                ...g,
                status: 'active',
                startedAt: data.tournaments[0].startedAt,
                board: 1,
            })),
        }),
    ],
    ['настройки', (data) => ({ ...data, settings: [{ key: 'theme', value: 42 }] })],
]
it.each(corruptions)(
    'отклоняет поврежденную копию (%s) до изменения БД',
    async (_label, corrupt) => {
        await fixture()
        const original = await exportBackup()
        await expect(restoreBackup(corrupt(original))).rejects.toThrow()
        expect(await exportBackup()).toEqual({ ...original, exportedAt: expect.any(String) })
    },
)
it('откатывает замену при сбое после очистки таблиц', async () => {
    await fixture()
    const original = await exportBackup()
    const fail = () => {
        throw new Error('Искусственный сбой записи')
    }
    db.games.hook('creating', fail)
    try {
        await expect(
            restoreBackup({
                ...original,
                players: original.players.map((p) => ({ ...p, name: 'Новое имя' })),
            }),
        ).rejects.toThrow()
    } finally {
        db.games.hook('creating').unsubscribe(fail)
    }
    expect(await exportBackup()).toEqual({ ...original, exportedAt: expect.any(String) })
})
