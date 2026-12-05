import { NavLink } from 'react-router-dom'
import { Trophy, UsersRound, History, Settings2 } from 'lucide-react'

const items = [
  {
    to: '/tournaments',
    title: 'Турниры',
    Icon: Trophy,
    silhouette:
      'M6 3a1 1 0 0 0-1 1v1H2v3a5 5 0 0 0 5 5h.3a7 7 0 0 0 3.2 1.8V18H9a2 2 0 0 0-2 2v1h10v-1a2 2 0 0 0-2-2h-1.5v-3.2a7 7 0 0 0 3.2-1.8h.3a5 5 0 0 0 5-5V5h-3V4a1 1 0 0 0-1-1H6ZM4 7h1v1a7 7 0 0 0 .6 2.7A3 3 0 0 1 4 8V7Zm16 0h-1v1a7 7 0 0 1-.6 2.7A3 3 0 0 0 20 8V7Z',
  },
  {
    to: '/players',
    title: 'Игроки',
    Icon: UsersRound,
    silhouette:
      'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm0 2c-4.1 0-7 2.5-7 5.5V21h14v-2.5c0-3-2.9-5.5-7-5.5Zm8-9a3.5 3.5 0 0 0-2 .6 6 6 0 0 1 0 6 3.5 3.5 0 1 0 2-6.6Zm0 9h-.3a7.3 7.3 0 0 1 1.3 4v4h4v-3.5c0-2.5-2-4.5-5-4.5Z',
  },
  {
    to: '/history',
    title: 'История',
    Icon: History,
    silhouette:
      'M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20Z' +
      'M12 5.9a1.1 1.1 0 0 1 1.1 1.1v3.8q0 .59 .49 .92l3.02 2.02a1.1 1.1 0 0 1-1.22 1.83l-4-2.67A1.1 1.1 0 0 1 10.9 12V7A1.1 1.1 0 0 1 12 5.9Z',
  },
  {
    to: '/settings',
    title: 'Настройки',
    Icon: Settings2,
    silhouette:
      'M3 5.5h3a3 3 0 0 1 5.7 0H21a1 1 0 0 1 0 2h-9.3A3 3 0 0 1 6 7.5H3a1 1 0 0 1 0-2Zm0 11h9.3a3 3 0 0 1 5.7 0h3a1 1 0 0 1 0 2h-3a3 3 0 0 1-5.7 0H3a1 1 0 0 1 0-2Z',
  },
]

export function Navigation() {
  return (
    <nav className="navigation" aria-label="Основная навигация">
      {items.map(({ to, title, Icon, silhouette }) => (
        <NavLink
          key={to}
          to={to}
          aria-label={title}
          className={({ isActive }) => (isActive ? 'nav-item selected' : 'nav-item')}
        >
          <svg
            className="nav-icon-filled"
            width={24}
            height={24}
            viewBox="0 0 24 24"
            fill="currentColor"
            aria-hidden="true"
          >
            <path fillRule="evenodd" d={silhouette} />
          </svg>
          <Icon className="nav-icon-outline" size={20} strokeWidth={1.7} aria-hidden="true" />
          <span className="nav-label">{title}</span>
        </NavLink>
      ))}
    </nav>
  )
}
