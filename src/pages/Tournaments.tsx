import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CirclePlay, Files, Grid2X2, Plus } from 'lucide-react'
import { useClub } from '@/app/data'
import { Button } from '@/components/ui/button'
import { Empty, Header, Panel, TournamentRow } from '@/components/shared/common'

export function Tournaments({ history = false }: { history?: boolean }) {
    const { tournaments, games } = useClub()
    const [filter, setFilter] = useState('all')
    const rows = tournaments
        .filter((t) => history === (t.status === 'finished'))
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
    const visible = rows.filter((t) => history || filter === 'all' || t.status === filter)
    return (
        <>
            <Header
                title={history ? 'История' : 'Турниры'}
                action={
                    !history && (
                        <Button asChild>
                            <Link to="/tournaments/new">
                                <Plus />
                                Создать турнир
                            </Link>
                        </Button>
                    )
                }
            />
            {!history && (
                <div className="metrics">
                    {[
                        {
                            title: 'В процессе',
                            value: rows.filter((t) => t.status === 'active').length,
                            Icon: CirclePlay,
                        },
                        {
                            title: 'Черновики',
                            value: rows.filter((t) => t.status === 'draft').length,
                            Icon: Files,
                        },
                        {
                            title: 'Занято досок',
                            value: games.filter((g) => g.status === 'active').length,
                            Icon: Grid2X2,
                        },
                    ].map(({ title, value, Icon }) => (
                        <div className="metric" key={title}>
                            <Icon size={19} />
                            <span>{title}</span>
                            <b>{value}</b>
                        </div>
                    ))}
                </div>
            )}
            <Panel title={history ? 'Завершенные турниры' : 'Турниры клуба'}>
                {!history && (
                    <div className="segments" aria-label="Фильтр турниров">
                        {[
                            ['all', 'Все'],
                            ['active', 'В процессе'],
                            ['draft', 'Черновики'],
                        ].map(([key, label]) => (
                            <button key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>
                                {label}
                            </button>
                        ))}
                    </div>
                )}
                {visible.length ? (
                    visible.map((t) => <TournamentRow key={t.id} t={t} />)
                ) : (
                    <Empty
                        title={
                            history
                                ? 'История пока пуста'
                                : rows.length
                                    ? 'Турниров в этой категории нет'
                                    : 'Пока нет турниров'
                        }
                    >
                        {history
                            ? 'Здесь появятся турниры, которые вы завершили.'
                            : !rows.length && 'Создайте первый турнир и выберите участников клуба.'}
                    </Empty>
                )}
            </Panel>
        </>
    )
}
