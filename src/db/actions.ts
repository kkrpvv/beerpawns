import { db } from './database'
import {
    type Draft,
    type Game,
    type Result,
    type Tournament,
    requireRule,
    validateDraft,
} from '@/domain/models'
import { cancelGame, recordResult, startGame } from '@/domain/tournament'
import { currentRound, generateRound, isComplete, makeGame, winner } from '@/domain/formats'
import {
    firstPlayoffGame,
    nextPlayoffGame,
    playoffDecision,
    playoffGames,
    playoffLeaders,
} from '@/domain/roundRobinPlayoff'
import { newId } from '@/lib/utils'

const now = () => new Date().toISOString()

export async function addPlayer(value: string) {
    const name = value.trim()
    requireRule(name, 'Введите имя игрока.')
    const time = now()
    return db.players.add({ id: newId(), name, createdAt: time, updatedAt: time, archived: false })
}
export async function editPlayer(id: string, change: { name: string } | { archived: boolean }) {
    if ('name' in change) {
        change = { name: change.name.trim() }
        requireRule(change.name, 'Введите имя игрока.')
    }
    requireRule(await db.players.update(id, { ...change, updatedAt: now() }), 'Игрок не найден.')
}

export async function createTournament(input: Draft) {
    validateDraft(input)
    return db.transaction('rw', db.players, db.tournaments, db.games, async () => {
        const players = await db.players.bulkGet(input.participants)
        requireRule(
            players.every((p) => p && !p.archived),
            'В списке участников есть недоступный игрок.',
        )
        const t: Tournament = {
            ...input,
            name: input.name.trim(),
            id: newId(),
            status: 'draft',
            createdAt: now(),
            startedAt: null,
            finishedAt: null,
        }
        await db.tournaments.add(t)
        await db.games.bulkAdd(generateRound(t, []))
        return t.id
    })
}

export async function editTournament(id: string, change: { name: string } | { archived: boolean }) {
    return db.transaction('rw', db.tournaments, db.games, async () => {
        const tournament = await db.tournaments.get(id)
        requireRule(tournament, 'Турнир не найден.')
        if ('name' in change) {
            const name = change.name.trim()
            requireRule(name, 'Введите название турнира.')
            await db.tournaments.update(id, { name })
            return
        }
        if (change.archived) {
            const running = await db.games.where({ tournamentId: id }).filter((g) => g.status === 'active').first()
            requireRule(!running, 'Сначала внесите результаты текущих партий или освободите доски.')
        }
        await db.tournaments.update(id, { archived: change.archived })
    })
}

async function playableTournament(id: string) {
    const tournament = await db.tournaments.get(id)
    requireRule(tournament, 'Турнир не найден.')
    requireRule(!tournament.archived, 'Сначала восстановите турнир из архива.')
    return tournament
}

export async function beginTournament(id: string) {
    return db.transaction('rw', db.tournaments, async () => {
        const t = await playableTournament(id)
        requireRule(t.status === 'draft', 'Начать можно только черновик.')
        await db.tournaments.update(id, { status: 'active', startedAt: now() })
    })
}

export async function assign(id: string, gameId: string, board: number, swap: boolean) {
    return db.transaction('rw', db.tournaments, db.games, async () => {
        const t = await playableTournament(id)
        const games = await db.games.where({ tournamentId: id }).toArray()
        const game = startGame(t, games, gameId, board, swap, now())
        const active = await db.games.where({ status: 'active' }).toArray()
        requireRule(
            !active.some((g) => [g.white, g.black].some((p) => p === game.white || p === game.black)),
            'Игрок уже участвует в другой партии.',
        )
        await db.games.put(game)
    })
}

export async function changeGame(expected: Game, result: Result | 'cancel') {
    return db.transaction('rw', db.games, db.tournaments, async () => {
        const game = await db.games.get(expected.id)
        requireRule(
            game &&
            game.startedAt === expected.startedAt &&
            game.status === expected.status &&
            game.result === expected.result &&
            game.white === expected.white &&
            game.black === expected.black,
            'Состояние партии изменилось. Откройте ее снова.',
        )
        const updated = result === 'cancel' ? cancelGame(game) : recordResult(game, result, now())
        const t = await playableTournament(game.tournamentId)
        if (t.playoffForFirst && result !== 'cancel' && result !== game.result) {
            const games = (await db.games.where({ tournamentId: t.id }).toArray()).map(
                (entry) => (entry.id === game.id ? updated : entry),
            )
            const series = playoffGames(games)
            if (game.playoffGame) {
                const decision = playoffDecision(series)
                requireRule(
                    t.status !== 'finished' || decision,
                    'Турнир завершен. Для этого результата понадобится еще одна партия плей-офф.',
                )
                if (decision) {
                    const extra = series.slice(decision.gamesPlayed)
                    requireRule(
                        extra.every((entry) => entry.status === 'planned'),
                        'Следующая партия плей-офф уже началась. Изменение результата сделало бы ее лишней.',
                    )
                    await db.games.bulkDelete(extra.map((entry) => entry.id))
                } else {
                    const last = series.at(-1)!
                    if (last.status === 'finished') await db.games.add(nextPlayoffGame(last))
                }
            } else {
                const leaders = playoffLeaders(t, games)
                const first = series[0]
                if (first) {
                    requireRule(
                        leaders.includes(first.white) && leaders.includes(first.black),
                        'Изменение результата поменяло бы состав уже сформированного плей-офф.',
                    )
                } else {
                    requireRule(
                        t.status !== 'finished' || !leaders.length,
                        'Турнир завершен. Для этого результата потребуется плей-офф.',
                    )
                }
            }
        }
        if (t.system === 'knockout' && result !== 'cancel' && result !== game.result) {
            const round = game.round!,
                slot = game.slot!,
                attempt = game.attempt!
            const stage = await db.games.where('[tournamentId+round]').equals([t.id, round]).toArray()
            const replay = stage.find((g) => g.slot === slot && g.attempt === attempt + 1)
            const following = await db.games
                .where('[tournamentId+round]')
                .equals([t.id, round + 1])
                .toArray()
            if (replay) {
                requireRule(
                    replay.status === 'planned',
                    'Переигровка уже началась. Изменение этого результата изменило бы сыгранную сетку.',
                )
                await db.games.delete(replay.id)
            }
            if (result === 'draw') {
                requireRule(
                    !following.length && t.status !== 'finished',
                    'Для ничьей нужна переигровка. Этот этап уже закрыт.',
                )
                await db.games.add(makeGame(t, round, slot, game.black, game.white, attempt + 1))
            } else if (following.length) {
                const dependent = following.find((g) => g.slot === Math.floor(slot / 2))
                requireRule(
                    dependent?.status === 'planned',
                    'Следующая встреча уже началась. Смена победителя нарушила бы сетку.',
                )
                const old = winner(game),
                    replacement = winner(updated)!
                await db.games.update(dependent.id, {
                    white: dependent.white === old ? replacement : dependent.white,
                    black: dependent.black === old ? replacement : dependent.black,
                })
            }
        }
        await db.games.put(updated)
    })
}

export async function beginFirstPlacePlayoff(id: string) {
    return db.transaction('rw', db.tournaments, db.games, async () => {
        const tournament = await playableTournament(id)
        const games = await db.games.where({ tournamentId: id }).toArray()
        await db.games.add(firstPlayoffGame(tournament, games))
    })
}

export async function advanceRound(id: string, expectedRound: number) {
    return db.transaction('rw', db.games, db.tournaments, async () => {
        const t = await playableTournament(id)
        requireRule(
            t.status === 'active' && t.system !== 'round-robin',
            'Турнир недоступен для жеребьевки.',
        )
        const games = await db.games.where({ tournamentId: id }).toArray()
        requireRule(currentRound(games) === expectedRound, 'Следующий тур уже сформирован.')
        await db.games.bulkAdd(generateRound(t, games))
    })
}
export async function finishTournament(id: string) {
    return db.transaction('rw', db.games, db.tournaments, async () => {
        const t = await playableTournament(id)
        const games = await db.games.where({ tournamentId: id }).toArray()
        requireRule(
            t.status === 'active' && isComplete(t, games),
            'Для завершения внесите результаты всех партий.',
        )
        await db.tournaments.update(id, { status: 'finished', finishedAt: now() })
    })
}
