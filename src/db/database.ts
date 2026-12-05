import Dexie, { type Table } from 'dexie'
import type { Game, Player, Setting, Tournament } from '@/domain/models'

export class ClubDatabase extends Dexie {
  players!: Table<Player, string>
  tournaments!: Table<Tournament, string>
  games!: Table<Game, string>
  settings!: Table<Setting, string>

  constructor(databaseName = 'beer-pawns') {
    super(databaseName)
    this.version(1).stores({
      players: 'id',
      tournaments: 'id, date, status, *participants',
      games: 'id, tournamentId, status',
      settings: 'key',
    })
    // Legacy round-robin games intentionally have no round and need no rewrite.
    this.version(2).stores({ games: 'id, tournamentId, status, [tournamentId+round]' })
  }
}
export const db = new ClubDatabase()

export function readClub(database: ClubDatabase = db) {
  return database.transaction('r', database.tables, async () => ({
    players: await database.players.toArray(),
    tournaments: await database.tournaments.toArray(),
    games: await database.games.toArray(),
    settings: await database.settings.toArray(),
  }))
}
