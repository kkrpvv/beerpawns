import { Link } from 'react-router-dom'
import { CirclePlay, Files, Grid2X2, Plus } from 'lucide-react'
import { useClub } from '@/app/data'
import { Button } from '@/components/ui/button'
import { Empty, Header, Panel, TournamentRow } from '@/components/shared/common'
import { SwipeTabs } from '@/components/shared/swipe-tabs'

const tournamentTabs = [
    ['all', 'Все'],
    ['active', 'В процессе'],
    ['draft', 'Черновики'],
] as const

export function Tournaments({ history = false }: { history?: boolean }) {
    const { tournaments, games } = useClub()
    const rows = tournaments
        .filter((t) => history === (t.status === 'finished'))
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
    function renderList(filter: (typeof tournamentTabs)[number][0] = 'all') {
        const visible = filter === 'all' ? rows : rows.filter((t) => t.status === filter)
        if (visible.length) return visible.map((t) => <TournamentRow key={t.id} t={t} />)
        if (history) {
            return (
                <Empty title="История пока пуста">
                    Здесь появятся турниры, которые вы завершили.
                </Empty>
            )
        }
        return (
            <Empty title={rows.length ? 'Турниров в этой категории нет' : 'Пока нет турниров'}>
                {!rows.length && 'Создайте первый турнир и выберите участников клуба.'}
            </Empty>
        )
    }
    return (
        <>
            <Header
                title={history ? 'История' : 'Турниры'}
                action={
                    !history && (
                        <Button asChild>
                            <Link to="/tournaments/new">
                                <Plus />
                                Новый турнир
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
                {history ? (
                    renderList()
                ) : (
                    <SwipeTabs label="Фильтр турниров" tabs={tournamentTabs}>
                        {renderList}
                    </SwipeTabs>
                )}
            </Panel>
        </>
    )
}
