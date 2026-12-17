import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import * as Dialog from '@radix-ui/react-dialog'
import { ArrowLeft, ChevronRight, ChessPawn, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useAction } from '@/hooks/useAction'
import { addPlayer } from '@/db/actions'
import { displayDate } from '@/lib/utils'
import type { Tournament } from '@/domain/models'

const tournamentBadges = {
    draft: { label: 'Ожидание', tone: 'archived' },
    active: { label: 'В процессе', tone: 'success' },
    finished: { label: 'Завершен', tone: 'neutral' },
} as const

export function TournamentStatusBadge({ status, archived }: Pick<Tournament, 'status' | 'archived'>) {
    if (archived) return <span className="badge" data-tone="archived">В архиве</span>
    const { label, tone } = tournamentBadges[status]
    return <span className="badge" data-tone={tone}>{label}</span>
}

export function Header({
    title,
    back,
    action,
}: {
    title: string
    back?: { to: string; label: string }
    action?: ReactNode
}) {
    return (
        <header className="page-head">
            {back && (
                <Link className="back" to={back.to}>
                    <ArrowLeft size={16} />
                    {back.label}
                </Link>
            )}
            <div className="heading-line">
                <h1>{title}</h1>
                {action}
            </div>
        </header>
    )
}
export function Panel({ title, children }: { title?: string; children: ReactNode }) {
    return (
        <Card className="panel">
            {title && <h2>{title}</h2>}
            {children}
        </Card>
    )
}
export function Empty({ compact = false }: { compact?: boolean }) {
    const text = 'Список пуст'
    if (compact) return <p>{text}</p>
    return (
        <div className="empty">
            <ChessPawn aria-hidden="true" size={34} strokeWidth={1.4} />
            <h3>{text}</h3>
        </div>
    )
}
export function ErrorText({ text }: { text: string }) {
    return text ? (
        <p role="alert" className="error">
            {text}
        </p>
    ) : null
}
export function Sheet({
    title,
    close,
    children,
}: {
    title: string
    close: () => void
    children: ReactNode
}) {
    const sheet = useRef<HTMLDivElement>(null)
    useLayoutEffect(() => {
        const viewport = window.visualViewport
        const root = document.getElementById('root')
        if (!viewport || !root || !window.matchMedia('(width < 700px)').matches) return
        const scrollY = window.scrollY
        const theme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
        const originalColor = theme?.content
        if (theme) theme.content = '#858585'
        root.style.setProperty('--page-offset', -scrollY + 'px')
        root.classList.add('sheet-open')
        const update = () => {
            const node = sheet.current
            if (!node) return
            const hidden = Math.max(document.documentElement.clientHeight, window.innerHeight) - viewport.height
            const keyboard = viewport.scale === 1 && (hidden > 100 || viewport.offsetTop > 100)
            root.style.height = keyboard ? viewport.offsetTop + viewport.height + 'px' : ''
            node.toggleAttribute('data-keyboard', keyboard)
            node.style.setProperty('--visible-height', viewport.height + 'px')
            node.style.setProperty('--keyboard-offset', Math.max(0, hidden - viewport.offsetTop) + 'px')
        }
        update()
        viewport.addEventListener('resize', update)
        viewport.addEventListener('scroll', update)
        return () => {
            viewport.removeEventListener('resize', update)
            viewport.removeEventListener('scroll', update)
            if (theme && originalColor !== undefined) theme.content = originalColor
            root.classList.remove('sheet-open')
            root.style.removeProperty('--page-offset')
            root.style.removeProperty('height')
            window.scrollTo(0, scrollY)
        }
    }, [])
    return (
        <Dialog.Root
            open
            onOpenChange={(v) => {
                if (!v) close()
            }}
        >
            <Dialog.Portal>
                <Dialog.Overlay className="overlay" />
                <Dialog.Content
                    ref={sheet}
                    className="sheet"
                    aria-describedby={undefined}
                    onFocusCapture={({ target }) => {
                        if (!(target instanceof HTMLInputElement) || target.type === 'checkbox' ||
                            !window.matchMedia('(display-mode: standalone) and (width < 700px)').matches ||
                            !CSS.supports('-webkit-touch-callout', 'none')) return
                        // Keep WebKit from panning the page to the field before the sheet moves.
                        target.style.transform = 'translateY(-200vh)'
                        requestAnimationFrame(() => target.style.removeProperty('transform'))
                    }}
                >
                    <div className="sheet-body">
                        <div className="line">
                            <Dialog.Title asChild>
                                <h2>{title}</h2>
                            </Dialog.Title>
                            <Dialog.Close asChild>
                                <Button type="button" variant="ghost" aria-label="Закрыть">
                                    <X />
                                </Button>
                            </Dialog.Close>
                        </div>
                        {children}
                    </div>
                </Dialog.Content>
            </Dialog.Portal>
        </Dialog.Root>
    )
}
export function Confirm({
    title,
    description,
    label,
    close,
    task,
}: {
    title: string
    description: ReactNode
    label: string
    close: () => void
    task: () => Promise<unknown>
}) {
    const action = useAction()
    return (
        <Sheet title={title} close={close}>
            <div>{description}</div>
            <ErrorText text={action.error} />
            <div className="actions">
                <Button
                    disabled={action.busy}
                    onClick={async () => {
                        if (await action.run(task, 'Сохранено')) close()
                    }}
                >
                    {label}
                </Button>
                <Button variant="muted" onClick={close}>
                    Отмена
                </Button>
            </div>
        </Sheet>
    )
}
export function PlayerForm({
    initial = '',
    save,
    close,
}: {
    initial?: string
    save?: (value: string) => Promise<unknown>
    close: (id?: string) => void
}) {
    return (
        <NameForm
            title={save ? 'Изменить имя' : 'Новый игрок'}
            label="Имя или псевдоним"
            message="Игрок сохранен"
            initial={initial}
            save={save ?? addPlayer}
            close={close}
        />
    )
}

export function NameForm({ title, label, message, initial, save, close }: {
    title: string
    label: string
    message: string
    initial: string
    save: (value: string) => Promise<unknown>
    close: (id?: string) => void
}) {
    const [value, setValue] = useState(initial)
    const action = useAction()
    return (
        <Sheet title={title} close={() => close()}>
            <form
                className="stack"
                onSubmit={async (e) => {
                    e.preventDefault()
                    let id: string | undefined
                    if (
                        await action.run(async () => {
                            const saved = await save(value)
                            if (typeof saved === 'string') id = saved
                        }, message)
                    )
                        close(id)
                }}
            >
                <Input
                    aria-label={label}
                    value={value}
                    onChange={(e) => setValue(e.target.value)}
                    required
                    autoComplete="off"
                />
                <ErrorText text={action.error} />
                <Button disabled={action.busy}>Сохранить</Button>
            </form>
        </Sheet>
    )
}
export function TournamentRow({ t }: { t: Tournament }) {
    return (
        <Link className="list-row" to={'/tournaments/' + encodeURIComponent(t.id)}>
            <div className="grow">
                <strong>{t.name}</strong>
                <small>
                    {displayDate(t.date)} · Участников {t.participants.length}
                </small>
            </div>
            <TournamentStatusBadge status={t.status} archived={t.archived} />
            <ChevronRight size={17} />
        </Link>
    )
}
