import { useEffect, useState } from 'react'
import { EventToast, HudBar, PausedBanner } from './components/HudBar'
import { NavBar, type PageId } from './components/NavBar'
import { VirtualCursor } from './components/VirtualCursor'
import { PerfMeter, perfEnabled } from './components/PerfMeter'
import { Computer } from './pages/Computer'
import { Dashboard } from './pages/Dashboard'
import { InteractiveDemo } from './pages/InteractiveDemo'
import { Settings } from './pages/Settings'
import { Welcome } from './pages/Welcome'
import { YouTube } from './pages/YouTube'
import { useMedia } from './media/playerController'
import { useTracking } from './state/trackingStore'

export default function App() {
  const [page, setPage] = useState<PageId | 'welcome'>('welcome')
  const paused = useTracking((s) => s.status === 'paused')
  const tracking = useTracking((s) => s.status === 'running' || s.status === 'paused')
  const cinema = useMedia((s) => s.cinema)

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [page])

  return (
    <div className={`app ${paused ? 'is-paused' : ''} ${tracking ? 'is-tracking' : ''} ${cinema ? 'is-cinema' : ''}`}>
      <div className="ambient" aria-hidden="true">
        <div className="ambient__orb ambient__orb--a" />
        <div className="ambient__orb ambient__orb--b" />
        <div className="ambient__orb ambient__orb--c" />
      </div>

      {page === 'welcome' ? (
        <Welcome onContinue={() => setPage('dashboard')} />
      ) : (
        <>
          <HudBar />
          <div key={page} className="page-transition">
            {page === 'dashboard' && <Dashboard />}
            {page === 'demo' && <InteractiveDemo />}
            {page === 'youtube' && <YouTube />}
            {page === 'computer' && <Computer />}
            {page === 'settings' && <Settings />}
          </div>
          <NavBar page={page} onNavigate={setPage} />
          <PausedBanner />
        </>
      )}

      <EventToast />
      {perfEnabled() && <PerfMeter />}
      <VirtualCursor />
    </div>
  )
}
