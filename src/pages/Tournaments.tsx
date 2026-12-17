import { Link, useSearchParams } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { useClub } from '@/app/data'
import { Button } from '@/components/ui/button'
import { Empty, Header, Panel, TournamentRow } from '@/components/shared/common'
import { SwipeTabs } from '@/components/shared/swipe-tabs'

const tournamentTabs = [
    ['all', 'Все'],
    ['finished', 'Завершенные'],
    ['archive', 'Архив'],
] as const

const statusOrder = { active: 0, draft: 1, finished: 2 }

export function Tournaments() {
    const { tournaments } = useClub()
    const [params, setParams] = useSearchParams()
    const requestedTab = params.get('tab')
    const filter = tournamentTabs.find(([key]) => key === requestedTab)?.[0] ?? 'all'
    const visible = tournaments
        .filter((t) => filter === 'archive' ? t.archived : !t.archived && (filter === 'all' || t.status === filter))
        .sort(
            (a, b) =>
                statusOrder[a.status] - statusOrder[b.status] ||
                b.date.localeCompare(a.date) ||
                b.createdAt.localeCompare(a.createdAt),
        )

    return (
        <>
            <Header
                title="Турниры"
                action={
                    <Button asChild>
                        <Link to="/tournaments/new">
                            <Plus />
                            Новый турнир
                        </Link>
                    </Button>
                }
            />
            <Panel>
                <SwipeTabs
                    label="Фильтр турниров"
                    tabs={tournamentTabs}
                    value={filter}
                    onChange={(tab) => setParams(tab === 'all' ? {} : { tab }, { replace: true })}
                >
                    {visible.length ? (
                        visible.map((t) => <TournamentRow key={t.id} t={t} />)
                    ) : (
                        <Empty />
                    )}
                </SwipeTabs>
            </Panel>
        </>
    )
}
