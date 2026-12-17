import { z } from 'zod'

const id = z.string().trim().min(1)
const name = z.string().trim().min(1, 'Введите название или имя.')
const instant = z.iso.datetime()
export const resultSchema = z.enum(['white', 'draw', 'black'])
export const playerSchema = z.object({
    id,
    name,
    createdAt: instant,
    updatedAt: instant,
    archived: z.boolean(),
})
const draftSchema = z.object({
    name,
    date: z.iso.date(),
    participants: z.array(id).min(2),
    boards: z.number().int().positive(),
    system: z.enum(['round-robin', 'swiss', 'knockout']),
    swissRounds: z.number().int().positive().optional(),
    playoffForFirst: z.literal(true).optional(),
})
export const tournamentSchema = draftSchema.extend({
    id,
    archived: z.boolean().optional(),
    status: z.enum(['draft', 'active', 'finished']),
    createdAt: instant,
    startedAt: instant.nullable(),
    finishedAt: instant.nullable(),
})
export const gameSchema = z.object({
    playoffGame: z.number().int().positive().optional(),
    round: z.number().int().positive().optional(),
    slot: z.number().int().nonnegative().optional(),
    attempt: z.number().int().positive().optional(),
    id,
    tournamentId: id,
    white: id,
    black: id,
    board: z.number().int().positive().nullable(),
    status: z.enum(['planned', 'active', 'finished']),
    result: resultSchema.nullable(),
    startedAt: instant.nullable(),
    finishedAt: instant.nullable(),
})
export type Player = z.infer<typeof playerSchema>
export type Tournament = z.infer<typeof tournamentSchema>
export type Draft = z.infer<typeof draftSchema>
export type Game = z.infer<typeof gameSchema>
export type Result = z.infer<typeof resultSchema>

export const systemNames = {
    'round-robin': 'Круговая',
    swiss: 'Швейцарская',
    knockout: 'Олимпийская',
} as const
export function maxSwissRounds(count: number) {
    return count % 2 ? count : count - 1
}

export function requireRule(condition: unknown, message: string): asserts condition {
    if (!condition) throw new Error(message)
}
export function validateDraft(input: Draft) {
    requireRule(name.safeParse(input.name).success, 'Введите название турнира.')
    requireRule(z.iso.date().safeParse(input.date).success, 'Укажите дату проведения.')
    requireRule(
        Number.isSafeInteger(input.boards) && input.boards > 0,
        'Количество досок должно быть положительным целым числом.',
    )
    requireRule(input.participants.length >= 2, 'Выберите хотя бы двух игроков.')
    requireRule(
        new Set(input.participants).size === input.participants.length,
        'Участники не должны повторяться.',
    )
    requireRule(draftSchema.safeParse(input).success, 'Проверьте параметры турнира.')
    requireRule(
        !input.playoffForFirst || input.system === 'round-robin',
        'Плей-офф за первое место доступен в круговой системе.',
    )
    if (input.system === 'swiss') {
        requireRule(
            input.swissRounds && input.swissRounds <= maxSwissRounds(input.participants.length),
            'Число туров превышает число возможных встреч без повторов.',
        )
    } else
        requireRule(input.swissRounds === undefined, 'Число туров задается для швейцарской системы.')
}
