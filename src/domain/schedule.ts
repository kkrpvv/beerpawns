import { type Game, type Tournament } from './models'
import { eligible } from './tournament'

export function suggest(t: Tournament, games: Game[]): Game[] {
  if (t.status !== 'active') return []
  const free = t.boards - games.filter((g) => g.status === 'active').length
  if (free <= 0) return []
  const candidates = eligible(games)
  if (candidates.length <= 1) return candidates

  const history = games
    .filter((g) => g.status === 'finished')
    .sort((a, b) => a.finishedAt!.localeCompare(b.finishedAt!) || a.id.localeCompare(b.id))
  const playedByPlayer = new Map(t.participants.map((id) => [id, [] as Game[]]))
  for (const game of history) {
    playedByPlayer.get(game.white)?.push(game)
    if (game.black !== game.white) playedByPlayer.get(game.black)?.push(game)
  }
  const finishTimes = [...new Set(history.map((game) => game.finishedAt!))].sort()
  const nextFinish = new Map(
    finishTimes.slice(0, -1).map((time, index) => [time, finishTimes[index + 1]]),
  )

  // Waiting time is measured from the last finish (or tournament start). Comparing
  // timestamps instead of the current clock makes a recommendation reproducible.
  const workload = new Map(
    t.participants.map((id) => {
      const played = playedByPlayer.get(id)!
      let streak = 0
      for (let i = played.length - 1; i >= 0; i--) {
        streak++
        if (i === 0) break
        const next = nextFinish.get(played[i - 1].finishedAt!)
        if (next && next <= played[i].startedAt!) break
      }
      return [
        id,
        {
          count: played.length,
          last: Date.parse(played.at(-1)?.finishedAt ?? t.startedAt ?? t.createdAt),
          streak,
        },
      ]
    }),
  )
  const ranked = candidates
    .map((game) => {
      const a = workload.get(game.white)!,
        b = workload.get(game.black)!
      return { game, played: a.count + b.count, wait: a.last + b.last, streak: a.streak + b.streak }
    })
    .sort(
      (a, b) =>
        a.played - b.played ||
        a.streak - b.streak ||
        a.wait - b.wait ||
        a.game.id.localeCompare(b.game.id),
    )
  // Search for a maximum compatible set up to the board limit. Ranked traversal
  // resolves ties; bounds stop the search once a branch cannot improve the result.
  let best: Game[] = []
  const limit = Math.min(
    free,
    Math.floor(new Set(candidates.flatMap((g) => [g.white, g.black])).size / 2),
  )
  function search(edges: typeof ranked, chosen: Game[]) {
    if (chosen.length > best.length) best = [...chosen]
    if (best.length === limit) return
    for (let i = 0; i < edges.length; i++) {
      if (chosen.length + edges.length - i <= best.length) break
      const { game } = edges[i]
      const rest = edges
        .slice(i + 1)
        .filter(
          ({ game: other }) =>
            other.white !== game.white &&
            other.white !== game.black &&
            other.black !== game.white &&
            other.black !== game.black,
        )
      const remainingPlayers = new Set(rest.flatMap(({ game: g }) => [g.white, g.black]))
      if (chosen.length + 1 + Math.floor(remainingPlayers.size / 2) <= best.length) continue
      chosen.push(game)
      search(rest, chosen)
      chosen.pop()
      if (best.length === limit) break
    }
  }
  search(ranked, [])
  return best
}
