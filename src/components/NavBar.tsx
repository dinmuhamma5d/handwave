export type PageId = 'dashboard' | 'demo' | 'youtube' | 'computer' | 'settings'

const ITEMS: Array<{ id: PageId; label: string; icon: string }> = [
  { id: 'dashboard', label: 'Control', icon: '◉' },
  { id: 'demo', label: 'Explore', icon: '✦' },
  { id: 'youtube', label: 'YouTube', icon: '▶' },
  { id: 'computer', label: 'Computer', icon: '▭' },
  { id: 'settings', label: 'Settings', icon: '⚙︎' },
]

export function NavBar({ page, onNavigate }: { page: PageId; onNavigate: (p: PageId) => void }) {
  return (
    <nav className="nav" role="tablist" aria-label="Main">
      {ITEMS.map((item) => (
        <button
          key={item.id}
          type="button"
          role="tab"
          aria-selected={page === item.id}
          className={`nav__item ${page === item.id ? 'is-active' : ''}`}
          onClick={() => onNavigate(item.id)}
          data-hw-label={item.label}
        >
          <span className="nav__icon">{item.icon}</span>
          <span>{item.label}</span>
        </button>
      ))}
    </nav>
  )
}
