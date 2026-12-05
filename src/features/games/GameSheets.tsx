import { useState } from 'react'
import { ArrowDownUp } from 'lucide-react'
import { assign, changeGame } from '@/db/actions'
import type { Game, Result } from '@/domain/models'
import { useAction } from '@/hooks/useAction'
import { Button } from '@/components/ui/button'
import { SelectField } from '@/components/ui/select'
import { ErrorText, Sheet } from '@/components/shared/common'

export const scores: Record<Result, string> = { white: '1:0', draw: '½:½', black: '0:1' }
const outcomes: Record<Result, string> = {
    white: 'Победа белых',
    draw: 'Ничья',
    black: 'Победа черных',
}

export function Assignment({
    board,
    options,
    suggested,
    player,
    close,
}: {
    board: number
    options: Game[]
    suggested?: Game
    player: (id: string) => string
    close: () => void
}) {
    const [id, setId] = useState(suggested?.id ?? options[0]?.id)
    const [swap, setSwap] = useState(false)
    const action = useAction()
    const g = options.find((g) => g.id === id)
    const swapped = swap && !g?.playoffGame
    return (
        <Sheet title={'Доска ' + board} close={close}>
            <SelectField
                label="Пара игроков"
                value={g?.id}
                onChange={(value) => {
                    setId(value)
                    setSwap(false)
                }}
                options={options.map((g) => ({
                    value: g.id,
                    label:
                        player(g.white) +
                        ' — ' +
                        player(g.black) +
                        (g.playoffGame ? ' · Плей-офф, партия ' + g.playoffGame
                            : g.attempt && g.attempt > 1 ? ' · Переигровка ' + (g.attempt - 1) : ''),
                }))}
            />
            {g ? (
                <>
                    <div className="pair">
                        <span>
                            <small>Белые</small>
                            {player(swapped ? g.black : g.white)}
                        </span>
                        <span>
                            <small>Черные</small>
                            {player(swapped ? g.white : g.black)}
                        </span>
                    </div>
                    {!g.playoffGame && (
                        <Button variant="muted" onClick={() => setSwap((v) => !v)}>
                            <ArrowDownUp />
                            Поменять цвета
                        </Button>
                    )}
                    <Button
                        disabled={action.busy}
                        onClick={async () => {
                            if (
                                await action.run(() => assign(g.tournamentId, g.id, board, swapped), 'Партия начата')
                            )
                                close()
                        }}
                    >
                        Начать партию
                    </Button>
                </>
            ) : (
                <p>Пара больше недоступна. Выберите другую партию.</p>
            )}
            <ErrorText text={action.error} />
        </Sheet>
    )
}

export function ResultSheet({
    game,
    knockout,
    player,
    close,
}: {
    game: Game
    knockout: boolean
    player: (id: string) => string
    close: () => void
}) {
    const [result, setResult] = useState<Result | null>(game.result)
    const action = useAction()
    return (
        <Sheet title={game.result ? 'Исправить результат' : 'Результат партии'} close={close}>
            <p>
                {player(game.white)} — {player(game.black)}
            </p>
            <fieldset className="outcomes">
                <legend>Исход партии</legend>
                {(['white', 'draw', 'black'] as const).map((value) => (
                    <label key={value} className="check-row">
                        <input
                            type="radio"
                            name="result"
                            checked={result === value}
                            onChange={() => setResult(value)}
                        />
                        <strong>{scores[value]}</strong> {outcomes[value]}
                    </label>
                ))}
            </fieldset>
            {knockout && result === 'draw' && (
                <p>
                    При ничьей в этой встрече нужна отдельная переигровка. Запуск подтвердите на свободной
                    доске.
                </p>
            )}
            <ErrorText text={action.error} />
            <Button
                disabled={!result || action.busy}
                onClick={async () => {
                    if (result && (await action.run(() => changeGame(game, result), 'Результат сохранен')))
                        close()
                }}
            >
                Сохранить результат
            </Button>
        </Sheet>
    )
}
