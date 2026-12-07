import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ChessPawn, WifiOff } from 'lucide-react'
import { toast, Toaster } from 'sonner'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { readClub } from '@/db/database'
import { ClubContext } from './data'
import { Navigation } from '@/components/layout/Navigation'
import { Button } from '@/components/ui/button'
import { Header } from '@/components/shared/common'
import { Tournaments } from '@/pages/Tournaments'
import { Players, Profile } from '@/pages/Players'
import { NewTournament } from '@/pages/NewTournament'

const TournamentDetail = lazy(() => import('@/pages/TournamentDetail'))
const Settings = lazy(() => import('@/pages/Settings'))

function ScrollToTop() {
    const { pathname } = useLocation()
    useEffect(() => {
        window.scrollTo(0, 0)
    }, [pathname])
    return null
}

function Shell() {
    const data = useLiveQuery(() => readClub(), [])
    const [online, setOnline] = useState(navigator.onLine)
    const consentToReload = useRef(false)
    const {
        needRefresh: [refresh, setRefresh],
        updateServiceWorker,
    } = useRegisterSW({
        onOfflineReady: () => toast.success('Приложение готово к работе без интернета'),
        onNeedReload: () => {
            if (consentToReload.current) window.location.reload()
        },
    })
    useEffect(() => {
        const sync = () => setOnline(navigator.onLine)
        window.addEventListener('online', sync)
        window.addEventListener('offline', sync)
        return () => {
            window.removeEventListener('online', sync)
            window.removeEventListener('offline', sync)
        }
    }, [])
    return (
        <div className="shell">
            <aside className="sidebar">
                <div className="club-name">
                    <ChessPawn size={31} strokeWidth={1.6} />
                    <div>
                        <b>Beer Pawns</b>
                        <span>Chess Club</span>
                    </div>
                </div>
                <Navigation />
            </aside>
            <main>
                <ScrollToTop />
                {!online && (
                    <div className="notice">
                        <WifiOff size={16} />
                        Работа без интернета
                    </div>
                )}
                {refresh && (
                    <div className="notice">
                        Доступна новая версия.
                        <Button
                            onClick={() => {
                                consentToReload.current = true
                                void updateServiceWorker(true)
                            }}
                        >
                            Обновить
                        </Button>
                        <Button variant="ghost" onClick={() => setRefresh(false)}>
                            Позже
                        </Button>
                    </div>
                )}
                {data ? (
                    <ClubContext.Provider value={data}>
                        <Suspense fallback={<p role="status">Открываем экран…</p>}>
                            <Routes>
                                <Route path="/" element={<Navigate to="/tournaments" replace />} />
                                <Route path="/tournaments" element={<Tournaments key="current" />} />
                                <Route path="/history" element={<Tournaments key="history" history />} />
                                <Route path="/tournaments/new" element={<NewTournament />} />
                                <Route path="/tournaments/:id" element={<TournamentDetail />} />
                                <Route path="/players" element={<Players />} />
                                <Route path="/players/:id" element={<Profile />} />
                                <Route path="/settings" element={<Settings />} />
                                <Route
                                    path="*"
                                    element={
                                        <Header
                                            title="Страница не найдена"
                                            back={{ to: '/tournaments', label: 'Назад' }}
                                        />
                                    }
                                />
                            </Routes>
                        </Suspense>
                    </ClubContext.Provider>
                ) : (
                    <p role="status">Открываем базу клуба…</p>
                )}
            </main>
            <Toaster
                position="top-center"
                toastOptions={{
                    duration: 2500,
                    style: {
                        borderRadius: 'var(--toast-radius)',
                        background: 'var(--muted)',
                        border: 'none',
                        boxShadow: 'none',
                    },
                }}
            />
        </div>
    )
}
export function App() {
    return (
        <HashRouter>
            <Shell />
        </HashRouter>
    )
}
