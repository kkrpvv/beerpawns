import { NavLink } from 'react-router-dom'
import { Trophy, UsersRound, History, Settings2 } from 'lucide-react'
export function Navigation() {
  return (
    <nav className="navigation" aria-label="Основная навигация">
      {[
        { to: '/tournaments', title: 'Турниры', Icon: Trophy },
        { to: '/players', title: 'Игроки', Icon: UsersRound },
        { to: '/history', title: 'История', Icon: History },
        { to: '/settings', title: 'Настройки', Icon: Settings2 },
      ].map(({ to, title, Icon }) => (
        <NavLink
          key={to}
          to={to}
          aria-label={title}
          className={({ isActive }) => (isActive ? 'nav-item selected' : 'nav-item')}
        >
          <Icon size={20} strokeWidth={1.7} aria-hidden="true" />
          <span className="nav-label">{title}</span>
        </NavLink>
      ))}
    </nav>
  )
}
