import { requireRule, type Game, type Tournament } from './models'
import { standings } from './tournament'

export function swissByes(t: Tournament, games: Game[]) {
    const byes: string[] = []
    if (t.system !== 'swiss' || t.participants.length % 2 === 0) return byes
    for (const round of new Set(games.map((g) => g.round))) {
        const used = new Set(games.filter((g) => g.round === round).flatMap((g) => [g.white, g.black]))
        const player = t.participants.find((id) => !used.has(id))
        if (player) byes.push(player)
    }
    return byes
}

type Pair = [number, number]
// For long events keep a full factorization in reserve. Swapping alternating cycles
// between two unused rounds preserves every future pairing and every player's bye.
function calendar(size: number) {
    const ring = Array.from({ length: size }, (_, i) => i)
    return Array.from({ length: size - 1 }, () => {
        const partners = new Array<number>(size)
        for (let i = 0; i < size / 2; i++) {
            const a = ring[i],
                b = ring[size - 1 - i]
            partners[a] = b
            partners[b] = a
        }
        ring.splice(1, 0, ring.pop()!)
        return partners
    })
}

function reservePair(rounds: number[][], index: number, a: number, b: number, fixed: Set<number>) {
    const other = rounds.findIndex((r, i) => i >= index && r[a] === b)
    if (other < 0) return false
    if (other === index) return true
    const currentRound = rounds[index],
        otherRound = rounds[other]
    const cycle: number[] = []
    let at = a
    do {
        const partner = currentRound[at]
        if (fixed.has(at) || fixed.has(partner)) return false
        cycle.push(at, partner)
        at = otherRound[partner]
    } while (at !== a)
    for (const i of cycle) [currentRound[i], otherRound[i]] = [otherRound[i], currentRound[i]]
    return true
}

function previousPairs(t: Tournament, games: Game[]) {
    const seeds = new Map(t.participants.map((p, i) => [p, i]))
    const history: Pair[][] = []
    for (const game of [...games].sort((a, b) => a.round! - b.round! || a.slot! - b.slot!)) {
        const round = (history[game.round! - 1] ??= [])
        round.push([seeds.get(game.white)!, seeds.get(game.black)!])
    }
    if (t.participants.length % 2) {
        for (const round of history) {
            const played = new Set(round.flat())
            round.unshift([t.participants.length, t.participants.findIndex((_, i) => !played.has(i))])
        }
    }
    return history
}

function replayCalendar(size: number, history: Pair[][]) {
    const rounds = calendar(size)
    history.forEach((pairs, index) => {
        const fixed = new Set<number>()
        for (const [a, b] of pairs) {
            requireRule(
                reservePair(rounds, index, a, b, fixed),
                'Жеребьевка не соответствует календарю турнира.',
            )
            fixed.add(a)
            fixed.add(b)
        }
    })
    return rounds
}

export function swissPairs(t: Tournament, games: Game[]): [string, string][] {
    const ids = t.participants
    const size = ids.length + (ids.length % 2)
    const history = previousPairs(t, games)
    const played = Array.from({ length: size }, () => new Set<number>())
    history.flat().forEach(([a, b]) => {
        played[a].add(b)
        played[b].add(a)
    })
    const table = standings(ids, games, swissByes(t, games))
    const points = new Map(table.map((row) => [row.id, row.points]))
    const colour = ids.map((id) =>
        games.reduce((sum, g) => sum + Number(g.white === id) - Number(g.black === id), 0),
    )
    const ranked = ids
        .map((_, i) => i)
        .sort((a, b) => points.get(ids[b])! - points.get(ids[a])! || a - b)
    const bye = ids.length
    if (size > ids.length) ranked.unshift(bye)
    const score = (i: number) => points.get(ids[i]) ?? 0
    function rivals(a: number, remaining: number[]) {
        return remaining
            .filter((b) => b !== a && !played[a].has(b))
            .sort((b, c) =>
                a === bye
                    ? score(b) - score(c) || c - b
                    : Math.abs(score(a) - score(b)) - Math.abs(score(a) - score(c)) ||
                    Math.abs(colour[a] + colour[b]) - Math.abs(colour[a] + colour[c]) ||
                    b - c,
            )
    }
    const pairs: Pair[] = []
    if (t.swissRounds! <= size / 2) {
        // At this round limit the unused graph always has a perfect matching.
        function match(remaining: number[]): boolean {
            if (!remaining.length) return true
            const a = remaining[0]
            for (const b of rivals(a, remaining)) {
                pairs.push([a, b])
                if (match(remaining.filter((i) => i !== a && i !== b))) return true
                pairs.pop()
            }
            return false
        }
        requireRule(match(ranked), 'Не удалось составить пары этого тура.')
    } else {
        const rounds = replayCalendar(size, history)
        const fixed = new Set<number>()
        for (const a of ranked) {
            if (fixed.has(a)) continue
            const b = rivals(
                a,
                ranked.filter((i) => !fixed.has(i)),
            ).find((b) => reservePair(rounds, history.length, a, b, fixed))
            requireRule(b !== undefined, 'Не удалось составить пары этого тура.')
            pairs.push([a, b])
            fixed.add(a)
            fixed.add(b)
        }
    }
    return pairs
        .filter(([a]) => a !== bye)
        .map(([a, b], i) =>
            colour[a] < colour[b] || (colour[a] === colour[b] && (history.length + i) % 2 === 0)
                ? [ids[a], ids[b]]
                : [ids[b], ids[a]],
        )
}

export function validateSwissCalendar(t: Tournament, games: Game[]) {
    const size = t.participants.length + (t.participants.length % 2)
    if (t.swissRounds! > size / 2) replayCalendar(size, previousPairs(t, games))
}
