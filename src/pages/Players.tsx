import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Archive, ChevronRight, Pencil, Plus, Search, Undo2 } from 'lucide-react'
import { useClub } from '@/app/data'
import { editPlayer } from '@/db/actions'
import {
  Confirm,
  Empty,
  Header,
  Panel,
  PlayerForm,
  TournamentRow,
} from '@/components/shared/common'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

export function Players() {
  const { players } = useClub()
  const [archive, setArchive] = useState(false)
  const [search, setSearch] = useState('')
  const [adding, setAdding] = useState(false)
  const rows = players
    .filter(
      (p) =>
        p.archived === archive &&
        p.name.toLocaleLowerCase('ru').includes(search.trim().toLocaleLowerCase('ru')),
    )
    .sort((a, b) => a.name.localeCompare(b.name, 'ru'))
  return (
    <>
      <Header
        title="Игроки"
        action={
          <Button onClick={() => setAdding(true)}>
            <Plus />
            Добавить игрока
          </Button>
        }
      />
      <Panel>
        <div className="search">
          <Search size={18} />
          <Input
            aria-label="Поиск"
            placeholder="Поиск"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="segments">
          {['Участники', 'Архив'].map((s, i) => (
            <button
              key={s}
              aria-pressed={archive === Boolean(i)}
              onClick={() => setArchive(Boolean(i))}
            >
              {s}
            </button>
          ))}
        </div>
        {rows.length ? (
          rows.map((p) => (
            <Link className="list-row" key={p.id} to={'/players/' + encodeURIComponent(p.id)}>
              <span className="avatar">{p.name.slice(0, 1)}</span>
              <strong className="grow">{p.name}</strong>
              <ChevronRight size={17} />
            </Link>
          ))
        ) : (
          <Empty
            title={search ? 'Игроки не найдены' : archive ? 'Архив пуст' : 'Пока нет игроков'}
          />
        )}
      </Panel>
      {adding && <PlayerForm close={() => setAdding(false)} />}
    </>
  )
}

export function Profile() {
  const { players, tournaments } = useClub()
  const { id } = useParams()
  const p = players.find((p) => p.id === id)
  const [modal, setModal] = useState<'edit' | 'archive' | null>(null)
  if (!p) return <Header title="Игрок не найден" back={{ to: '/players', label: 'Назад' }} />
  const history = tournaments
    .filter((t) => t.participants.includes(p.id))
    .sort((a, b) => b.date.localeCompare(a.date))
  return (
    <>
      <Header title={p.name} back={{ to: '/players', label: 'Назад' }} />
      <Panel>
        <div className="line">
          <h2>Карточка игрока</h2>
          <span className="badge" data-tone={p.archived ? 'archived' : 'success'}>
            {p.archived ? 'В архиве' : 'Активен'}
          </span>
        </div>
        <div className="actions">
          <Button variant="outline" onClick={() => setModal('edit')}>
            <Pencil />
            Изменить имя
          </Button>
          <Button variant="ghost" onClick={() => setModal('archive')}>
            {p.archived ? <Undo2 /> : <Archive />}
            {p.archived ? 'Восстановить' : 'В архив'}
          </Button>
        </div>
      </Panel>
      <Panel title="Участие в турнирах">
        {history.length ? (
          history.map((t) => <TournamentRow key={t.id} t={t} />)
        ) : (
          <Empty title="Участий пока нет" />
        )}
      </Panel>
      {modal === 'edit' && (
        <PlayerForm
          initial={p.name}
          save={(name) => editPlayer(p.id, { name })}
          close={() => setModal(null)}
        />
      )}
      {modal === 'archive' && (
        <Confirm
          title={p.archived ? 'Восстановить игрока?' : 'Архивировать игрока?'}
          description={
            p.archived
              ? 'Игрок снова появится при выборе участников.'
              : 'История партий сохранится. Игрок исчезнет из списка для новых турниров.'
          }
          label={p.archived ? 'Восстановить' : 'Архивировать'}
          close={() => setModal(null)}
          task={() => editPlayer(p.id, { archived: !p.archived })}
        />
      )}
    </>
  )
}
