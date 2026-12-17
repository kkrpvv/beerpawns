import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { Archive, ChevronRight, Flag, Grid2X2, Play, Pencil, Undo2 } from 'lucide-react'
import { useClub } from '@/app/data'
import {
    advanceRound,
    beginFirstPlacePlayoff,
    beginTournament,
    changeGame,
    editTournament,
    finishTournament,
} from '@/db/actions'
import { readyToFinish } from '@/domain/tournament'
import { suggest } from '@/domain/schedule'
import { Confirm, Empty, Header, NameForm, Panel, TournamentStatusBadge, ErrorText } from '@/components/shared/common'
import { useAction } from '@/hooks/useAction'
import { Assignment, ResultSheet, scores } from '@/features/games/GameSheets'
import { Standings } from '@/features/games/Standings'
import { Rounds } from '@/features/games/Rounds'
import { currentRound, isComplete, roundCount, stageName, winner } from '@/domain/formats'
import { playoffDecision, playoffGames, playoffLeaders } from '@/domain/roundRobinPlayoff'
import { Button } from '@/components/ui/button'
import { displayDate } from '@/lib/utils'
import { systemNames, type Game } from '@/domain/models'

type Modal =
    | { type: 'assign'; board: number }
    | { type: 'result' | 'cancel'; game: Game }
    | { type: 'finish' | 'playoff' | 'rename' | 'archive' }
export default function TournamentDetail() {
    const { id } = useParams()
    const { tournaments, games: all, players } = useClub()
    const t = tournaments.find((t) => t.id === id)
    const [modal, setModal] = useState<Modal | null>(null)
    const [boardPage, setBoardPage] = useState(0)
    const action = useAction()
    if (!t)
        return <Header title="Турнир не найден" back={{ to: '/tournaments', label: 'Назад' }} />
    const games = all.filter((g) => g.tournamentId === id)
    const series = playoffGames(games)
    const regular = games.filter((g) => !g.playoffGame)
    const playoffPair = series.length ? [] : playoffLeaders(t, games)
    const running = games.filter((g) => g.status === 'active')
    const completed = regular.filter((g) => g.status === 'finished')
    const remaining = games.filter((g) => g.status === 'planned')
    const busy = new Set(all.filter((g) => g.status === 'active').flatMap((g) => [g.white, g.black]))
    const available = remaining.filter((g) => !busy.has(g.white) && !busy.has(g.black))
    const names = new Map(players.map((p) => [p.id, p.name]))
    const player = (id: string) => names.get(id) ?? 'Игрок'
    const close = () => setModal(null)
    const standingsProps = { tournament: t, games, player }
    const staged = t.system !== 'round-robin'
    const waiting = t.participants.filter(
        (id) =>
            !busy.has(id) &&
            (!(staged || series.length) || remaining.some((g) => g.white === id || g.black === id)),
    )
    const round = currentRound(games)
    const stage = games.filter((g) => g.round === round)
    const total =
        t.system === 'swiss'
            ? Math.floor(t.participants.length / 2) * roundCount(t)
            : t.system === 'knockout'
                ? t.participants.length - 1
                : regular.length
    const progress =
        t.system === 'knockout' ? games.filter((g) => winner(g)).length : completed.length
    const champion =
        t.system === 'knockout' && isComplete(t, games)
            ? winner(stage.find((g) => winner(g)))
            : playoffDecision(series)?.winner
    const done = t.status === 'finished'
    const active = !t.archived && t.status === 'active'
    const tab = t.archived ? '?tab=archive' : done ? '?tab=finished' : ''
    const back = { to: '/tournaments' + tab, label: 'Назад' }
    const pageSize = 12
    const boards = Array.from(
        { length: Math.min(pageSize, t.boards - boardPage * pageSize) },
        (_, i) => boardPage * pageSize + i + 1,
    )
    const proposalFor = (board: number) => {
        const availableIds = new Set(available.map((g) => g.id))
        const proposals = suggest(
            t,
            games.filter((g) => g.status !== 'planned' || availableIds.has(g.id)),
        )
        const freeBefore = board - 1 - running.filter((g) => g.board! < board).length
        return proposals[freeBefore] ?? proposals[0]
    }
    return (
        <>
            <Header
                title={t.name}
                back={back}
                action={<TournamentStatusBadge status={t.status} archived={t.archived} />}
            />
            <div className="actions">
                <Button variant="muted" onClick={() => setModal({ type: 'rename' })}>
                    <Pencil />
                    Переименовать
                </Button>
                <Button variant="ghost" onClick={() => setModal({ type: 'archive' })}>
                    {t.archived ? <Undo2 /> : <Archive />}
                    {t.archived ? 'Восстановить' : 'Архивировать'}
                </Button>
            </div>
            <Panel>
                <h2>{displayDate(t.date)}</h2>
                <p>
                    {systemNames[t.system]} система · Участников: {t.participants.length} · Досок: {t.boards}
                </p>
                {staged && (
                    <strong>
                        {stageName(t, round)} · Этап {round} из {roundCount(t)}
                    </strong>
                )}
                {champion && (
                    <p>
                        Победитель турнира: <strong>{player(champion)}</strong>
                    </p>
                )}
                <div>
                    <div className="line">
                        <strong>{t.system === 'knockout' ? 'Завершено встреч' : series.length ? 'Основной этап' : 'Прогресс турнира'}</strong>
                        <span>
                            {progress} / {total}
                        </span>
                    </div>
                    <progress aria-label="Прогресс турнира" max={total} value={progress} />
                    <small>
                        {t.system === 'knockout' ? 'Осталось встреч: ' : 'Осталось партий: '}
                        {total - progress}
                    </small>
                </div>
                {!t.archived && t.status === 'draft' && (
                    <Button
                        onClick={() => void action.run(() => beginTournament(t.id), 'Турнир начат')}
                        disabled={action.busy}
                    >
                        <Play />
                        Начать турнир
                    </Button>
                )}
                {active && staged && round < roundCount(t) && readyToFinish(games) && (
                    <Button
                        disabled={action.busy}
                        onClick={() => void action.run(() => advanceRound(t.id, round), 'Пары сформированы')}
                    >
                        Сформировать следующий тур
                    </Button>
                )}
                {active && isComplete(t, games) && (
                    <Button onClick={() => setModal({ type: 'finish' })}>
                        <Flag />
                        Завершить турнир
                    </Button>
                )}
                {active && playoffPair.length > 0 && (
                    <Button onClick={() => setModal({ type: 'playoff' })}>
                        <Play />
                        Начать плей-офф за 1-е место
                    </Button>
                )}
                <ErrorText text={action.error} />
            </Panel>
            {active && (
                <>
                    <section>
                        <h2 className="section-title">Шахматные доски</h2>
                        <div className="board-grid">
                            {boards.map((board) => {
                                const g = running.find((g) => g.board === board)
                                return (
                                    <Panel key={board}>
                                        <div className="line">
                                            <h3 className="icon-title">
                                                <Grid2X2 size={18} />
                                                Доска {board}
                                            </h3>
                                            <span className="badge" data-tone={g ? 'success' : 'info'}>
                                                {g?.playoffGame ? 'Плей-офф' : g ? 'В процессе' : 'Свободна'}
                                            </span>
                                        </div>
                                        {g ? (
                                            <>
                                                <div className="pair">
                                                    <span>
                                                        <small>Белые</small>
                                                        {player(g.white)}
                                                    </span>
                                                    <span>
                                                        <small>Черные</small>
                                                        {player(g.black)}
                                                    </span>
                                                </div>
                                                <div className="actions">
                                                    <Button onClick={() => setModal({ type: 'result', game: g })}>
                                                        Завершить
                                                    </Button>
                                                    <Button
                                                        variant="ghost"
                                                        onClick={() => setModal({ type: 'cancel', game: g })}
                                                    >
                                                        Отменить партию
                                                    </Button>
                                                </div>
                                            </>
                                        ) : available.length ? (
                                            <Button variant="muted" onClick={() => setModal({ type: 'assign', board })}>
                                                <Play />
                                                Назначить партию
                                            </Button>
                                        ) : (
                                            <p>
                                                {remaining.length ? 'Ожидание свободной пары' : 'Все пары уже назначены'}
                                            </p>
                                        )}
                                    </Panel>
                                )
                            })}
                        </div>
                        {t.boards > pageSize && (
                            <div className="actions">
                                <Button
                                    variant="muted"
                                    disabled={!boardPage}
                                    onClick={() => setBoardPage((v) => v - 1)}
                                >
                                    Предыдущие доски
                                </Button>
                                <Button
                                    variant="muted"
                                    disabled={(boardPage + 1) * pageSize >= t.boards}
                                    onClick={() => setBoardPage((v) => v + 1)}
                                >
                                    Следующие доски
                                </Button>
                            </div>
                        )}
                    </section>
                    <Panel title="Ожидающие игроки">
                        {waiting.length ? <p>{waiting.map(player).join(', ')}</p> : <Empty compact />}
                    </Panel>
                </>
            )}
            {staged && <Rounds t={t} games={games} player={player} />}
            <Panel>
                <Standings {...standingsProps} title={done ? 'Итоговая таблица' : 'Турнирная таблица'} />
            </Panel>
            {series.length > 0 && (
                <Panel title="Плей-офф за 1-е место">
                    {series.map((g) => (
                        <div className="list-row" key={g.id}>
                            <div className="grow">
                                <strong>{player(g.white)} — {player(g.black)}</strong>
                                <small>
                                    Партия {g.playoffGame} · {g.board ? 'Доска ' + g.board : 'Ожидает назначения'}
                                </small>
                            </div>
                            {g.result && (
                                <>
                                    <b>{scores[g.result]}</b>
                                    <Button
                                        variant="ghost"
                                        aria-label="Исправить результат партии плей-офф"
                                        disabled={t.archived}
                                        onClick={() => setModal({ type: 'result', game: g })}
                                    >
                                        <Pencil />
                                    </Button>
                                </>
                            )}
                        </div>
                    ))}
                </Panel>
            )}
            {!done && !series.length && (
                <Panel>
                    <details>
                        <summary className="disclosure-summary">
                            Оставшиеся пары: {remaining.length}
                            <ChevronRight size={17} aria-hidden="true" />
                        </summary>
                        {remaining.map((g) => (
                            <div className="list-row" key={g.id}>
                                {player(g.white)} — {player(g.black)}
                            </div>
                        ))}
                    </details>
                </Panel>
            )}
            <Panel title={'Сыгранные партии: ' + completed.length}>
                {completed.length ? (
                    completed.map((g) => (
                        <div key={g.id} className="list-row">
                            <div className="grow">
                                <strong>
                                    {player(g.white)} — {player(g.black)}
                                </strong>
                                <small>
                                    {staged && stageName(t, g.round!) + ' · '}
                                    {g.attempt && g.attempt > 1 ? 'Переигровка · ' : ''}Доска {g.board} · Белые /
                                    черные
                                </small>
                            </div>
                            <b>{scores[g.result!]}</b>
                            <Button
                                variant="ghost"
                                aria-label="Исправить результат"
                                disabled={t.archived}
                                onClick={() => setModal({ type: 'result', game: g })}
                            >
                                <Pencil />
                            </Button>
                        </div>
                    ))
                ) : (
                    <Empty compact />
                )}
            </Panel>
            {modal?.type === 'rename' && (
                <NameForm
                    title="Изменить название"
                    label="Название турнира"
                    message="Название сохранено"
                    initial={t.name}
                    save={(name) => editTournament(t.id, { name })}
                    close={close}
                />
            )}
            {modal?.type === 'archive' && (
                <Confirm
                    title={t.archived ? 'Восстановить турнир?' : 'Архивировать турнир?'}
                    description={t.archived
                        ? 'Турнир вернётся в общий список с прежним статусом.'
                        : 'Турнир переместится во вкладку «Архив». Все партии и результаты сохранятся.'}
                    label={t.archived ? 'Восстановить' : 'Архивировать'}
                    close={close}
                    task={() => editTournament(t.id, { archived: !t.archived })}
                />
            )}
            {modal?.type === 'assign' && (
                <Assignment
                    board={modal.board}
                    options={available}
                    suggested={proposalFor(modal.board)}
                    player={player}
                    close={close}
                />
            )}
            {modal?.type === 'result' && (
                <ResultSheet
                    game={modal.game}
                    knockout={t.system === 'knockout'}
                    player={player}
                    close={close}
                />
            )}
            {modal?.type === 'cancel' && (
                <Confirm
                    title="Отменить партию?"
                    description="Доска и оба игрока освободятся. Пара вернется в список оставшихся."
                    label="Отменить партию"
                    close={close}
                    task={() => changeGame(modal.game, 'cancel')}
                />
            )}
            {modal?.type === 'playoff' && (
                <Confirm
                    title="Начать плей-офф?"
                    description={
                        <>
                            <p>{playoffPair.map(player).join(' — ')}</p>
                            <p>Две партии со сменой цветов. При счете 1:1 игра продолжится до первой победы.</p>
                        </>
                    }
                    label="Подтвердить плей-офф"
                    close={close}
                    task={() => beginFirstPlacePlayoff(t.id)}
                />
            )}
            {modal?.type === 'finish' && (
                <Confirm
                    title="Завершить турнир?"
                    description={
                        <>
                            <p>Все результаты внесены. Турнир сохранится в истории с этой итоговой таблицей.</p>
                            <Standings {...standingsProps} />
                        </>
                    }
                    label="Подтвердить завершение"
                    close={close}
                    task={() => finishTournament(t.id)}
                />
            )}
        </>
    )
}
