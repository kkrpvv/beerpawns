import { describe, expect, it } from 'vitest'
import type { Game, Tournament } from '@/domain/models'
import {
    cancelGame,
    eligible,
    readyToFinish,
    recordResult,
    roundRobin,
    standings,
    startGame,
} from '@/domain/tournament'
import { suggest } from '@/domain/schedule'

const stamp = (tick: number) => new Date(Date.UTC(2026, 0, 1, 0, tick)).toISOString()
function fixture(n: number, boards: number): Tournament {
    return {
        id: 'club',
        name: 'Турнир',
        date: '2026-01-01',
        participants: Array.from({ length: n }, (_, i) => String(i)),
        status: 'active',
        system: 'round-robin',
        boards,
        createdAt: stamp(0),
        startedAt: stamp(0),
        finishedAt: null,
    }
}

describe.each([
    [2, 1, 1],
    [3, 1, 3],
    [4, 2, 6],
    [5, 2, 10],
    [6, 2, 15],
    [6, 3, 15],
    [7, 2, 21],
    [10, 3, 45],
])('%i участников, %i досок', (n, boards, total) => {
    const t = fixture(n, boards)
    it('создает все уникальные пары и балансирует цвета', () => {
        const games = roundRobin(t)
        expect(games).toHaveLength(total)
        expect(new Set(games.map((g) => [g.white, g.black].sort().join(','))).size).toBe(total)
        for (const id of t.participants) {
            const w = games.filter((g) => g.white === id).length,
                b = games.filter((g) => g.black === id).length
            expect(w + b).toBe(n - 1)
            expect(Math.abs(w - b)).toBeLessThanOrEqual(1)
        }
    })
    it.each(['first', 'last', 'alternate'])('завершает турнир при порядке %s', (order) => {
        const games = roundRobin(t)
        let tick = 0
        const put = (g: Game) => {
            games[games.findIndex((old) => old.id === g.id)] = g
        }
        while (!readyToFinish(games)) {
            expect(tick++).toBeLessThan(total + 1)
            const suggested = suggest(t, games)
            expect(suggest(t, [...games].reverse())).toEqual(suggested)
            for (const g of suggested) {
                let board = 1
                while (games.some((g) => g.status === 'active' && g.board === board)) board++
                put(startGame(t, games, g.id, board, false, stamp(tick)))
            }
            const active = games.filter((g) => g.status === 'active')
            expect(active.length).toBeGreaterThan(0)
            expect(active.length).toBeLessThanOrEqual(boards)
            expect(new Set(active.map((g) => g.board)).size).toBe(active.length)
            expect(new Set(active.flatMap((g) => [g.white, g.black])).size).toBe(active.length * 2)
            const g = order === 'last' || (order === 'alternate' && tick % 2) ? active.at(-1)! : active[0]
            put(recordResult(g, 'draw', stamp(tick)))
        }
        expect(games.filter((g) => g.result === 'draw')).toHaveLength(total)
    })
})

it('учитывает совместимость пар до выбора первой доски', () => {
    const t = fixture(4, 2)
    const subset = roundRobin(t).filter((g) => ['club/0-1', 'club/0-2', 'club/1-3'].includes(g.id))
    expect(suggest(t, subset).map((g) => g.id)).toEqual(['club/0-2', 'club/1-3'])
})

it('учитывает нагрузку, время ожидания и серии без отдыха', () => {
    const t = fixture(8, 1)
    const games = roundRobin(t)
    const match = (a: string, b: string) =>
        games.find((g) => [g.white, g.black].includes(a) && [g.white, g.black].includes(b))!
    const past = (a: string, b: string, start: number, end: number) => ({
        ...match(a, b),
        status: 'finished' as const,
        result: 'draw' as const,
        startedAt: stamp(start),
        finishedAt: stamp(end),
        board: 1,
    })
    const options = [match('0', '1'), match('2', '3')]
    expect(suggest(t, [...options, past('0', '4', 1, 2)])[0]).toEqual(options[1])
    expect(suggest(t, [...options, past('0', '4', 1, 2), past('2', '4', 3, 4)])[0]).toEqual(
        options[0],
    )
    expect(
        suggest(t, [
            ...options,
            past('0', '4', 1, 2),
            past('0', '5', 2, 3),
            past('2', '6', 0, 1),
            past('2', '7', 4, 5),
        ])[0],
    ).toEqual(options[1])
})

it('защищает доски, игроков и статусы при назначении, отмене и исправлении', () => {
    const t = fixture(3, 2),
        games = roundRobin(t)
    const first = games[0],
        second = games[1]
    expect(() => startGame({ ...t, status: 'draft' }, games, first.id, 1, false, stamp(1))).toThrow()
    for (const board of [0, 1.5, 3])
        expect(() => startGame(t, games, first.id, board, false, stamp(1))).toThrow()
    games[0] = startGame(t, games, first.id, 1, true, stamp(1))
    expect([games[0].white, games[0].black]).toEqual([first.black, first.white])
    expect(suggest(t, games)).toEqual([])
    expect(() => startGame(t, games, second.id, 1, false, stamp(2))).toThrow(/занята/)
    expect(() => startGame(t, games, second.id, 2, false, stamp(2))).toThrow(/недоступны/)
    games[0] = cancelGame(games[0])
    expect(games[0]).toMatchObject({ status: 'planned', board: null, startedAt: null })
    expect(eligible(games)).toHaveLength(3)
    expect(() => recordResult(games[0], 'white', stamp(2))).toThrow()
    games[0] = recordResult(startGame(t, games, first.id, 1, true, stamp(2)), 'white', stamp(3))
    expect(() => startGame(t, games, first.id, 1, false, stamp(4))).toThrow()
    expect(() => cancelGame(games[0])).toThrow()
    games[1] = startGame(t, games, second.id, 1, false, stamp(4))
    const corrected = recordResult(games[0], 'black', stamp(5))
    expect(corrected).toEqual({ ...games[0], result: 'black' })
    expect(standings(t.participants, [corrected, games[1]])[0]).toMatchObject({
        id: corrected.black,
        played: 1,
        wins: 1,
        points: 1,
        place: 1,
    })
    expect(standings(t.participants, [corrected])[2].place).toBe(2)
    const draw = recordResult(corrected, 'draw', stamp(6))
    expect(standings(t.participants, [draw]).map((r) => [r.place, r.points, r.draws])).toEqual([
        [1, 0.5, 1],
        [1, 0.5, 1],
        [3, 0, 0],
    ])
})

it('сразу использует освободившуюся доску, пока вторая занята', () => {
    const t = fixture(6, 2),
        games = roundRobin(t)
    const [a, b] = suggest(t, games)
    for (const [i, g] of [a, b].entries())
        games[games.indexOf(g)] = startGame(t, games, g.id, i + 1, false, stamp(i))
    const index = games.findIndex((g) => g.id === a.id)
    games[index] = recordResult(games[index], 'black', stamp(3))
    const [next] = suggest(t, games)
    expect(startGame(t, games, next.id, 1, false, stamp(4)).board).toBe(1)
    expect(games.find((g) => g.id === b.id)?.status).toBe('active')
})
