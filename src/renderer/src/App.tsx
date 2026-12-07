import React from 'react'
import { HashRouter as Router, Routes, Route, Navigate } from 'react-router-dom'
import { useAppStore } from './store/useAppStore'
import Layout from './components/Layout'
import './DesignSystem.css'

import LiveTV from './pages/LiveTV'
import Movies from './pages/Movies'
import SeriesPage from './pages/Series'
import SportsCenter from './pages/SportsCenter'
import Settings from './pages/Settings'
import Favorites from './pages/Favorites'
import Recent from './pages/Recent'
import { XStreamClient } from './api/XStreamClient'
import { M3UClient } from './api/M3UClient'
import { mapIptvError } from './utils/errorMapper'
import { sessionIdentity } from './utils/catalog'
import { partitionCatalog } from './utils/partitionCatalog'
import DebugConsole from './components/DebugConsole'
import { initRendererLogger } from './utils/logger'

const LoadingScreen = ({ onComplete }: { onComplete: () => void }) => {
  const client = useAppStore((state) => state.client)
  const setCategories = useAppStore((state) => state.setCategories)
  const [progress, setProgress] = React.useState(0)
  const [status, setStatus] = React.useState('Initializing...')
  const [errorDetails, setErrorDetails] = React.useState<string | null>(null)
  const [updateAvailable, setUpdateAvailable] = React.useState<boolean>(false)

  const sync = React.useCallback(async () => {
    if (!client) return
    setErrorDetails(null)
    setProgress(0)

    // 1. Immediate Update Check (Don't await, let it run in background/IPC)
    try {
      // @ts-ignore: Check for updates via IPC
      window.electron.ipcRenderer.invoke('check-for-updates').catch(() => {})
    } catch (e) {}

    try {
      setStatus('Checking for cached data...')
      const loadCache = useAppStore.getState().loadCache
      const saveCache = useAppStore.getState().saveCache

      const hasCache = await loadCache()
      const lastSync = useAppStore.getState().lastSync
      const CACHE_FRESHNESS_LIMIT = 12 * 60 * 60 * 1000 // 12 hours

      if (hasCache && lastSync && Date.now() - lastSync < CACHE_FRESHNESS_LIMIT) {
        setStatus('Instant Load from Cache...')
        setProgress(100)
        setTimeout(onComplete, 800)
        return
      }

      setStatus('Connecting to Server...')
      // Verify connection first
      await client.authenticate()
      setProgress(10)

      setStatus('Fetching Live Categories...')
      const liveCats = await client.getLiveCategories()
      const liveCatList = Array.isArray(liveCats) ? liveCats : []
      setCategories('live', liveCatList)
      setProgress(25)

      setStatus('Syncing Live TV Channels...')
      const allLive = await client.getLiveStreams()
      const liveRaw = Array.isArray(allLive) ? allLive : []
      setProgress(50)

      setStatus('Syncing Movies...')
      const vodCats = await client.getVodCategories()
      const vodCatList = Array.isArray(vodCats) ? vodCats : []
      setCategories('vod', vodCatList)
      const allVod = await client.getVodStreams()
      const vodRaw = Array.isArray(allVod) ? allVod : []
      setProgress(75)

      setStatus('Syncing Series...')
      const seriesCats = await client.getSeriesCategories()
      setCategories('series', Array.isArray(seriesCats) ? seriesCats : [])
      const allSeries = await client.getSeries()
      const seriesRaw = Array.isArray(allSeries) ? allSeries : []

      const partitioned = partitionCatalog({
        live: liveRaw,
        vod: vodRaw,
        series: seriesRaw,
        liveCategories: liveCatList,
        vodCategories: vodCatList
      })
      setCategories('live', partitioned.liveCategories)
      useAppStore.getState().setAllStreams('live', partitioned.live)
      useAppStore.getState().setAllStreams('vod', partitioned.vod)
      useAppStore.getState().setAllStreams('series', partitioned.series)
      console.log(
        `[Sync] Catalog partitioned | live=${partitioned.live.length} vod=${partitioned.vod.length} series=${partitioned.series.length}`
      )

      setStatus('Finalizing & Caching...')
      await saveCache()

      setProgress(100)
      setStatus('Complete!')
      setTimeout(onComplete, 1000)
    } catch (error: any) {
      console.error('Sync failed', error)
      setStatus('Error loading content.')
      setErrorDetails(mapIptvError(error))
    }
  }, [client, onComplete, setCategories])

  React.useEffect(() => {
    // Listen for update notifications while syncing
    // @ts-ignore
    const removeListener = window.electron.ipcRenderer.on('update-status', (status: string) => {
      if (status === 'available') {
        setUpdateAvailable(true)
      }
    })

    sync()
    return () => {
      if (typeof removeListener === 'function') removeListener()
    }
  }, [sync])

  return (
    <div className="flex flex-col items-center justify-center h-screen w-screen bg-[#0a0a0c]">
      <div className="w-full max-w-md space-y-6 text-center">
        <h2 className="text-3xl font-black italic uppercase tracking-tighter text-white">
          Nova IPTV
        </h2>
        <div className="relative h-2 w-full bg-white/5 rounded-full overflow-hidden border border-white/10">
          <div
            className="absolute inset-y-0 left-0 bg-theme transition-all duration-500 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>
        <div className="flex items-center justify-between text-zinc-500 font-bold text-xs uppercase tracking-widest">
          <span>{status}</span>
          <span>{progress}%</span>
        </div>

        {updateAvailable && (
          <div className="bg-theme/20 border border-theme/40 rounded-2xl p-6 animate-in fade-in zoom-in duration-500">
            <h3 className="text-white font-black uppercase text-sm mb-2 italic">Update Ready!</h3>
            <p className="text-zinc-400 text-xs font-medium mb-4 italic">
              A new version of Nova is available. You can update now to skip this sync process.
            </p>
            <button
              onClick={() => {
                // @ts-ignore
                window.electron.ipcRenderer.invoke('download-update')
                // For immediate visual feedback, we can also just show a toast or change status
                setStatus('Downloading Update...')
              }}
              className="btn-premium px-6 py-2.5 text-[10px] font-black uppercase tracking-widest"
            >
              Update & Restart
            </button>
          </div>
        )}

        {errorDetails ? (
          <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-500">
            <div className="bg-theme/10 border border-theme/20 rounded-2xl p-6 text-left">
              <h3 className="text-theme font-bold mb-1 uppercase text-xs tracking-widest">
                Diagnostic Info
              </h3>
              <p className="text-theme/80 text-sm font-medium leading-relaxed mb-4">
                {errorDetails}
              </p>
              <div className="text-[10px] text-zinc-500 font-mono bg-black/20 p-3 rounded-lg break-all">
                URL: {client?.getStreamUrl(0).split('/movie/')[0] || 'Unknown'}
              </div>
            </div>
            <div className="flex flex-col gap-3">
              <button onClick={() => sync()} className="btn-premium py-3 px-8 text-sm font-bold">
                Try Again
              </button>
              <button
                onClick={() => useAppStore.getState().logout()}
                className="text-zinc-500 hover:text-white text-xs font-bold uppercase tracking-widest transition-colors py-2"
              >
                Change Credentials / Logout
              </button>
            </div>
          </div>
        ) : (
          <div className="h-[200px]" /> // Placeholder to keep layout stable
        )}
      </div>
    </div>
  )
}

const Login = () => {
  const { setSession, setIsAddingAccount, session } = useAppStore()
  const [playlistType, setPlaylistType] = React.useState<'xtream' | 'm3u'>('xtream')
  const [connectionName, setConnectionName] = React.useState('')
  const [url, setUrl] = React.useState('')
  const [username, setUsername] = React.useState('')
  const [password, setPassword] = React.useState('')
  const [isValidating, setIsValidating] = React.useState(false)
  const [validationError, setValidationError] = React.useState<string | null>(null)

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setValidationError(null)
    const cleanUrl = url.trim()
    if (!cleanUrl) return

    if (!cleanUrl.startsWith('http')) {
      setValidationError('Playlist URL must start with http:// or https://')
      return
    }

    const name = connectionName.trim() || 'My Playlist'
    const tempSession: any = { connectionName: name, url: cleanUrl }
    if (playlistType === 'xtream') {
      tempSession.type = 'xtream'
      tempSession.username = username
      tempSession.password = password
    } else {
      tempSession.type = 'm3u'
    }

    setIsValidating(true)
    try {
      const client =
        tempSession.type === 'xtream'
          ? new XStreamClient(tempSession)
          : new M3UClient(tempSession.url)

      await client.authenticate()
      setSession(tempSession)
    } catch (err: any) {
      console.error('Validation failed', err)
      setValidationError(err.message || 'Failed to connect to playlist')
    } finally {
      setIsValidating(false)
    }
  }

  return (
    <div className="flex flex-col items-center justify-center h-screen w-screen bg-[#0a0a0c] bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-blue-900/10 via-transparent to-transparent">
      <div className="glass-surface p-12 rounded-3xl w-full max-w-md space-y-8">
        <div className="text-center">
          <h1 className="text-4xl font-black italic tracking-tighter text-white">Nova IPTV</h1>
          <p className="text-zinc-500 mt-2 font-medium">Add your playlist connection</p>
        </div>

        {/* Tab Selection */}
        <div className="flex bg-white/5 p-1 rounded-2xl border border-white/5">
          <button
            type="button"
            onClick={() => setPlaylistType('xtream')}
            className={`flex-1 py-3 px-4 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${playlistType === 'xtream' ? 'bg-theme text-white shadow-lg shadow-theme/20' : 'text-zinc-500 hover:text-white'}`}
          >
            Xtream Codes
          </button>
          <button
            type="button"
            onClick={() => setPlaylistType('m3u')}
            className={`flex-1 py-3 px-4 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${playlistType === 'm3u' ? 'bg-theme text-white shadow-lg shadow-theme/20' : 'text-zinc-500 hover:text-white'}`}
          >
            M3U Link
          </button>
        </div>

        <form onSubmit={handleLogin} className="space-y-4">
          <input
            type="text"
            placeholder="Connection Name (e.g., Nova App)"
            className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-theme ring-theme transition-all font-medium"
            value={connectionName}
            onChange={(e) => setConnectionName(e.target.value)}
          />

          <input
            type="text"
            placeholder={
              playlistType === 'xtream'
                ? 'Server URL (e.g., http://live.tv:8080)'
                : 'M3U Link (e.g., http://host.com/playlist.m3u)'
            }
            className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-theme ring-theme transition-all font-medium"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />

          {playlistType === 'xtream' && (
            <>
              <input
                type="text"
                placeholder="Username"
                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-theme ring-theme transition-all font-medium"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
              <input
                type="password"
                placeholder="Password"
                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-theme ring-theme transition-all font-medium"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </>
          )}

          {validationError && (
            <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-4 text-red-500 text-xs font-bold animate-in fade-in slide-in-from-top-1">
              Error: {validationError}
            </div>
          )}

          <button
            type="submit"
            disabled={isValidating}
            className="w-full btn-premium py-4 font-bold text-lg mt-4 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-2"
          >
            {isValidating ? (
              <>
                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                <span>Verifying...</span>
              </>
            ) : (
              <span>Connect Playlist</span>
            )}
          </button>

          {session && (
            <button
              type="button"
              onClick={() => setIsAddingAccount(false)}
              className="w-full py-3 text-zinc-500 hover:text-white font-bold text-xs uppercase tracking-[0.2em] transition-all"
            >
              Cancel & Return
            </button>
          )}
        </form>
      </div>
    </div>
  )
}

const App = (): React.JSX.Element => {
  const session = useAppStore((state) => state.session)
  const isAddingAccount = useAppStore((state) => state.isAddingAccount)
  const rehydrateClient = useAppStore((state) => state.rehydrateClient)
  const sessionKey = sessionIdentity(session)
  const [syncedFor, setSyncedFor] = React.useState<string | null>(null)
  const [isDebugOpen, setIsDebugOpen] = React.useState(false)

  const themeColor = useAppStore((state) => state.themeColor)

  React.useEffect(() => {
    rehydrateClient()
  }, [rehydrateClient])

  React.useEffect(() => {
    document.documentElement.style.setProperty('--theme-primary', themeColor)
  }, [themeColor])

  React.useEffect(() => {
    initRendererLogger()

    const handleKeyDown = (e: KeyboardEvent) => {
      // Toggle Debug Console with Ctrl+Shift+D (or Cmd+Shift+D)
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'd') {
        e.preventDefault()
        setIsDebugOpen((prev) => !prev)
        console.log('[App] Diagnostic console toggled.')
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  if (!session || isAddingAccount) {
    return <Login />
  }

  if (syncedFor !== sessionKey) {
    return <LoadingScreen key={sessionKey} onComplete={() => setSyncedFor(sessionKey)} />
  }

  return (
    <Router>
      <Layout>
        <Routes>
          <Route path="/live" element={<LiveTV />} />
          <Route path="/movies" element={<Movies />} />
          <Route path="/series" element={<SeriesPage />} />
          <Route path="/sports" element={<SportsCenter />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/favorites" element={<Favorites />} />
          <Route path="/recent" element={<Recent />} />
          <Route path="*" element={<Navigate to="/live" replace />} />
        </Routes>
      </Layout>
      <DebugConsole isOpen={isDebugOpen} onClose={() => setIsDebugOpen(false)} />
    </Router>
  )
}

export default App
