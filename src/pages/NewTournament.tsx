import { useId, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { UserRoundPlus } from 'lucide-react'
import { useClub } from '@/app/data'
import { createTournament } from '@/db/actions'
import { useAction } from '@/hooks/useAction'
import { localDate } from '@/lib/utils'
import { Empty, Header, Panel, PlayerForm, ErrorText } from '@/components/shared/common'
import { PlayerRowContent, PlayerSearch } from '@/components/shared/player-list'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SelectField } from '@/components/ui/select'
import { systemNames, maxSwissRounds, type Draft } from '@/domain/models'

export function NewTournament() {
    const { players } = useClub()
    const navigate = useNavigate()
    const roundsHintId = useId()
    const playoffHintId = useId()
    const [name, setName] = useState('')
    const [date, setDate] = useState(localDate)
    const [boards, setBoards] = useState('1')
    const [selected, setSelected] = useState<string[]>([])
    const [system, setSystem] = useState<Draft['system']>('round-robin')
    const [playoffForFirst, setPlayoffForFirst] = useState(false)
    const [rounds, setRounds] = useState<string | null>(null)
    const swissRounds =
        rounds ?? String(Math.max(1, Math.ceil(Math.log2(Math.max(2, selected.length)))))
    const [adding, setAdding] = useState(false)
    const [search, setSearch] = useState('')
    const availablePlayers = players
        .filter((p) => !p.archived && p.name.toLocaleLowerCase('ru').includes(search.trim().toLocaleLowerCase('ru')))
        .sort((a, b) => a.name.localeCompare(b.name, 'ru'))
    const action = useAction()
    return (
        <>
            <Header title="Новый турнир" back={{ to: '/tournaments', label: 'Назад' }} />
            <form
                className="stack form-width"
                onSubmit={(e) => {
                    e.preventDefault()
                    void action.run(async () => {
                        const id = await createTournament({
                            name,
                            date,
                            boards: Number(boards),
                            participants: selected,
                            system,
                            ...(system === 'swiss' ? { swissRounds: Number(swissRounds) } : {}),
                            ...(system === 'round-robin' && playoffForFirst ? { playoffForFirst: true } : {}),
                        })
                        navigate('/tournaments/' + id, { replace: true })
                    }, 'Черновик турнира создан')
                }}
            >
                <Panel title="Параметры турнира">
                    <label>
                        Название
                        <Input value={name} onChange={(e) => setName(e.target.value)} required />
                    </label>
                    <div className="form-grid">
                        <label>
                            Дата проведения
                            <Input
                                type="date"
                                value={date}
                                onChange={(e) => setDate(e.target.value)}
                                required
                            />
                        </label>
                        <label>
                            Количество досок
                            <Input
                                type="number"
                                min="1"
                                step="1"
                                inputMode="numeric"
                                value={boards}
                                onChange={(e) => setBoards(e.target.value)}
                                required
                            />
                        </label>
                    </div>
                    <SelectField
                        label="Система проведения"
                        value={system}
                        onChange={setSystem}
                        options={(['round-robin', 'swiss', 'knockout'] as const).map((value) => ({
                            value,
                            label: systemNames[value],
                        }))}
                    />
                    {system === 'round-robin' && (
                        <div className="-mt-2">
                            <label className="check-row">
                                <input
                                    type="checkbox"
                                    checked={playoffForFirst}
                                    onChange={(e) => setPlayoffForFirst(e.target.checked)}
                                    aria-describedby={playoffHintId}
                                />
                                Плей-офф за 1-е место
                            </label>
                            <small className="mt-1" id={playoffHintId}>
                                При равенстве ровно двух лидеров они сыграют две короткие партии со сменой цветов.
                                При счете 1:1 игра продолжится до первой победы.
                            </small>
                        </div>
                    )}
                    {system === 'swiss' && (
                        <>
                            <label>
                                Число туров
                                <Input
                                    className="block"
                                    type="number"
                                    inputMode="numeric"
                                    min={1}
                                    max={Math.max(1, maxSwissRounds(selected.length))}
                                    step={1}
                                    required
                                    aria-describedby={roundsHintId}
                                    value={swissRounds}
                                    onChange={(e) => setRounds(e.target.value)}
                                />
                            </label>
                            <small id={roundsHintId}>
                                Пары следующего тура зависят от набранных очков. При пропуске тура участник получает
                                1 очко.
                            </small>
                        </>
                    )}
                    {system === 'knockout' && (
                        <small>
                            Проигравший выбывает. При ничьей соперники играют еще раз со сменой цветов. 
                        </small>
                    )}
                </Panel>
                <Panel title={'Участники: ' + selected.length}>
                    <PlayerSearch value={search} onChange={setSearch} />
                    {availablePlayers.length ? (
                        availablePlayers.map((p) => (
                            <label className="list-row player-choice" key={p.id}>
                                <PlayerRowContent name={p.name}>
                                    <input
                                        type="checkbox"
                                        checked={selected.includes(p.id)}
                                        onChange={(event) => {
                                            const checked = event.target.checked
                                            setSelected((previous) =>
                                                checked
                                                    ? [...previous, p.id]
                                                    : previous.filter((id) => id !== p.id),
                                            )
                                        }}
                                    />
                                </PlayerRowContent>
                            </label>
                        ))
                    ) : (
                        <Empty title={search.trim() ? 'Игроки не найдены' : 'Пока нет игроков'} />
                    )}
                    <small>Для турнира нужны хотя бы два игрока.</small>
                    <Button type="button" variant="muted" onClick={() => setAdding(true)}>
                        <UserRoundPlus />
                        Добавить нового игрока
                    </Button>
                </Panel>
                <ErrorText text={action.error} />
                <Button disabled={action.busy}>Создать турнир</Button>
            </form>
            {adding && (
                <PlayerForm
                    close={(id) => {
                        setAdding(false)
                        if (id) setSelected((prev) => [...prev, id])
                    }}
                />
            )}
        </>
    )
}
