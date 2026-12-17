import { z } from 'zod'
import { db, readClub, type ClubDatabase } from './database'
import {
    gameSchema,
    playerSchema,
    requireRule,
    tournamentSchema,
    validateDraft,
} from '@/domain/models'
import { isComplete } from '@/domain/formats'
import { validateSchedule } from '@/domain/validateSchedule'

const schema = z.object({
    formatVersion: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
    exportedAt: z.iso.datetime(),
    players: z.array(playerSchema),
    tournaments: z.array(tournamentSchema),
    games: z.array(gameSchema),
    // Keep the field for compatibility with older exports.
    settings: z.array(z.object({ key: z.string().min(1), value: z.string() })),
})
export type Backup = z.infer<typeof schema>
function unique(values: string[]) {
    requireRule(new Set(values).size === values.length, 'В копии обнаружены повторяющиеся записи.')
}

export function validateBackup(input: unknown): Backup {
    const parsed = schema.safeParse(input)
    requireRule(parsed.success, 'Неверный формат, версия или поля резервной копии.')
    const data = parsed.data
    requireRule(
        data.formatVersion >= 2 || data.tournaments.every((t) => t.system === 'round-robin'),
        'Для этого турнира требуется формат копии 2.',
    )
    requireRule(
        data.formatVersion >= 3 ||
            (data.tournaments.every((t) => !t.playoffForFirst) && data.games.every((g) => !g.playoffGame)),
        'Для плей-офф за первое место требуется формат копии 3.',
    )
    requireRule(
        data.formatVersion >= 4 || data.tournaments.every((t) => !t.archived),
        'Для архивных турниров требуется формат копии 4.',
    )
    for (const table of [data.players, data.tournaments, data.games])
        unique(table.map((row) => row.id))
    unique(data.settings.map((s) => s.key))
    const players = new Set(data.players.map((p) => p.id))
    requireRule(
        data.players.every((p) => p.updatedAt >= p.createdAt),
        'Некорректные даты игрока.',
    )
    const gamesByTournament = new Map(data.tournaments.map((t) => [t.id, [] as Backup['games']]))
    for (const game of data.games) {
        const games = gamesByTournament.get(game.tournamentId)
        requireRule(games, 'У партии отсутствует турнир.')
        games.push(game)
    }
    const busyPlayers: string[] = []
    for (const t of data.tournaments) {
        validateDraft(t)
        requireRule(
            t.participants.every((id) => players.has(id)),
            'Участник турнира отсутствует в базе.',
        )
        requireRule(
            (t.status === 'draft') === (t.startedAt === null) &&
            (t.status === 'finished') === (t.finishedAt !== null) &&
            (!t.startedAt || t.startedAt >= t.createdAt) &&
            (!t.finishedAt || t.finishedAt >= t.startedAt!),
            'Некорректные даты турнира.',
        )
        const games = gamesByTournament.get(t.id)!
        const participants = new Set(t.participants)
        const activeBoards: string[] = []
        for (const g of games) {
            requireRule(
                g.white !== g.black && participants.has(g.white) && participants.has(g.black),
                'Некорректная пара игроков.',
            )
            if (g.status === 'planned') {
                requireRule(
                    [g.board, g.startedAt, g.finishedAt, g.result].every((v) => v === null),
                    'Некорректная запланированная партия.',
                )
                continue
            }
            requireRule(
                t.startedAt && g.startedAt && g.startedAt >= t.startedAt && g.board && g.board <= t.boards,
                'Некорректное назначение партии.',
            )
            if (g.status === 'active') {
                requireRule(
                    !t.archived && t.status === 'active' && !g.result && !g.finishedAt,
                    'Некорректная активная партия.',
                )
                busyPlayers.push(g.white, g.black)
                activeBoards.push(String(g.board))
            } else {
                requireRule(
                    g.result &&
                    g.finishedAt &&
                    g.finishedAt >= g.startedAt &&
                    (!t.finishedAt || g.finishedAt <= t.finishedAt),
                    'Некорректный результат партии.',
                )
            }
        }
        unique(activeBoards)
        validateSchedule(t, games)
        requireRule(
            t.status !== 'finished' || isComplete(t, games),
            'В завершенном турнире пропущен результат.',
        )
    }
    unique(busyPlayers)
    return { ...data, settings: [] }
}

export async function exportBackup(database: ClubDatabase = db): Promise<Backup> {
    const data = await readClub(database)
    return {
        formatVersion: data.tournaments.some((t) => t.archived)
            ? 4
            : data.tournaments.some((t) => t.playoffForFirst) ? 3 : 2,
        exportedAt: new Date().toISOString(),
        settings: [],
        ...data,
    }
}

export async function restoreBackup(input: unknown, database: ClubDatabase = db) {
    const data = validateBackup(input)
    await database.transaction('rw', database.tables, async () => {
        for (const table of database.tables) await table.clear()
        await database.players.bulkAdd(data.players)
        await database.tournaments.bulkAdd(data.tournaments)
        await database.games.bulkAdd(data.games)
    })
}
