import React from 'react';
import { HashRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { useAppStore } from './store/useAppStore';
import Layout from './components/Layout';
import './DesignSystem.css';

import LiveTV from './pages/LiveTV';
import Movies from './pages/Movies';
import SeriesPage from './pages/Series';
import SportsCenter from './pages/SportsCenter';
import Settings from './pages/Settings';
import Favorites from './pages/Favorites';
import Recent from './pages/Recent';


const LoadingScreen = ({ onComplete }: { onComplete: () => void }) => {
  const client = useAppStore(state => state.client);
  const setCategories = useAppStore(state => state.setCategories);
  const [progress, setProgress] = React.useState(0);
  const [status, setStatus] = React.useState('Initializing...');
  const [errorDetails, setErrorDetails] = React.useState<string | null>(null);

  const sync = React.useCallback(async () => {
    if (!client) return;
    setErrorDetails(null);
    setProgress(0);
    try {
      setStatus('Checking for cached data...');
      const loadCache = useAppStore.getState().loadCache;
      const saveCache = useAppStore.getState().saveCache;

      const hasCache = await loadCache();
      const lastSync = useAppStore.getState().lastSync;
      const CACHE_FRESHNESS_LIMIT = 12 * 60 * 60 * 1000; // 12 hours

      if (hasCache && lastSync && (Date.now() - lastSync < CACHE_FRESHNESS_LIMIT)) {
        setStatus('Instant Load from Cache...');
        setProgress(100);
        setTimeout(onComplete, 800);
        return;
      }

      setStatus('Connecting to Server...');
      // Verify connection first
      await client.authenticate();
      setProgress(10);

      setStatus('Fetching Live Categories...');
      const liveCats = await client.getLiveCategories();
      setCategories('live', Array.isArray(liveCats) ? liveCats : []);
      setProgress(25);

      setStatus('Syncing Live TV Channels...');
      const allLive = await client.getLiveStreams();
      useAppStore.getState().setAllStreams('live', Array.isArray(allLive) ? allLive : []);
      setProgress(50);

      setStatus('Syncing Movies...');
      const vodCats = await client.getVodCategories();
      setCategories('vod', Array.isArray(vodCats) ? vodCats : []);
      const allVod = await client.getVodStreams();
      useAppStore.getState().setAllStreams('vod', Array.isArray(allVod) ? allVod : []);
      setProgress(75);

      setStatus('Syncing Series...');
      const seriesCats = await client.getSeriesCategories();
      setCategories('series', Array.isArray(seriesCats) ? seriesCats : []);
      const allSeries = await client.getSeries();
      useAppStore.getState().setAllStreams('series', Array.isArray(allSeries) ? allSeries : []);

      setStatus('Finalizing & Caching...');
      await saveCache();

      setProgress(100);
      setStatus('Complete!');
      setTimeout(onComplete, 1000);
    } catch (error: any) {
      console.error('Sync failed', error);
      setStatus('Error loading content.');

      let detail = error.message || 'Unknown error occurred';
      if (error.code) detail += ` [Code: ${error.code}]`;
      if (error.response?.status) detail += ` [Status: ${error.response.status}]`;
      if (!client?.getStreamUrl(0).startsWith('http')) detail += ' (Warning: URL protocol missing)';

      setErrorDetails(detail);
    }
  }, [client, onComplete, setCategories]);

  React.useEffect(() => {
    sync();
  }, [sync]);

  return (
    <div className="flex flex-col items-center justify-center h-screen w-screen bg-[#0a0a0c]">
      <div className="w-full max-w-md space-y-6 text-center">
        <h2 className="text-3xl font-black italic uppercase tracking-tighter text-white">Nova IPTV</h2>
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

        {errorDetails ? (
          <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-500">
            <div className="bg-theme/10 border border-theme/20 rounded-2xl p-6 text-left">
              <h3 className="text-theme font-bold mb-1 uppercase text-xs tracking-widest">Diagnostic Info</h3>
              <p className="text-theme/80 text-sm font-medium leading-relaxed mb-4">{errorDetails}</p>
              <div className="text-[10px] text-zinc-500 font-mono bg-black/20 p-3 rounded-lg break-all">
                URL: {client?.getStreamUrl(0).split('/movie/')[0] || 'Unknown'}
              </div>
            </div>
            <div className="flex flex-col gap-3">
              <button
                onClick={() => sync()}
                className="btn-premium py-3 px-8 text-sm font-bold"
              >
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
  );
};

const Login = () => {
  const { setSession, setIsAddingAccount, session } = useAppStore();
  const [connectionName, setConnectionName] = React.useState('');
  const [url, setUrl] = React.useState('');
  const [username, setUsername] = React.useState('');
  const [password, setPassword] = React.useState('');

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    let finalUrl = url.trim();
    if (finalUrl && !finalUrl.startsWith('http')) {
      finalUrl = 'http://' + finalUrl;
    }
    setSession({ connectionName, url: finalUrl, username, password });
  };

  return (
    <div className="flex flex-col items-center justify-center h-screen w-screen bg-[#0a0a0c] bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-blue-900/10 via-transparent to-transparent">
      <div className="glass-surface p-12 rounded-3xl w-full max-w-md space-y-8">
        <div className="text-center">
          <h1 className="text-4xl font-black italic tracking-tighter text-white">Nova IPTV</h1>
          <p className="text-zinc-500 mt-2 font-medium">Enter your Xstream credentials</p>
        </div>
        <form onSubmit={handleLogin} className="space-y-4">
          <input
            type="text"
            placeholder="Connection Name (e.g., Living Room App)"
            className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-theme ring-theme transition-all font-medium"
            value={connectionName}
            onChange={e => setConnectionName(e.target.value)}
          />
          <input
            type="text"
            placeholder="Server URL (e.g., http://live.tv:8080)"
            className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-theme ring-theme transition-all font-medium"
            value={url}
            onChange={e => setUrl(e.target.value)}
          />
          <input
            type="text"
            placeholder="Username"
            className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-theme ring-theme transition-all font-medium"
            value={username}
            onChange={e => setUsername(e.target.value)}
          />
          <input
            type="password"
            placeholder="Password"
            className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-theme ring-theme transition-all font-medium"
            value={password}
            onChange={e => setPassword(e.target.value)}
          />
          <button type="submit" className="w-full btn-premium py-4 font-bold text-lg mt-4">
            Connect Playlist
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
  );
};

const App = (): React.JSX.Element => {
  const session = useAppStore(state => state.session);
  const isAddingAccount = useAppStore(state => state.isAddingAccount);
  const rehydrateClient = useAppStore(state => state.rehydrateClient);
  const [isSynced, setIsSynced] = React.useState(false);

  const themeColor = useAppStore(state => state.themeColor);

  React.useEffect(() => {
    rehydrateClient();
  }, [rehydrateClient]);

  React.useEffect(() => {
    document.documentElement.style.setProperty('--theme-primary', themeColor);
  }, [themeColor]);

  if (!session || isAddingAccount) {
    return <Login />;
  }

  if (!isSynced) {
    return <LoadingScreen onComplete={() => setIsSynced(true)} />;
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
    </Router>
  );
};

export default App;
