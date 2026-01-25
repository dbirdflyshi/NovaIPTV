import { Settings as SettingsIcon, Globe, Zap, Users, Palette, Plus, Trash2, RefreshCcw, Download, CheckCircle2, AlertCircle } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { isMobile, isElectron } from '../utils/platform';
import { useState, useEffect } from 'react';

const Settings: React.FC = () => {
    const {
        session,
        accounts,
        themeColor,
        latinOnly,
        setLatinOnly,
        switchAccount,
        removeAccount,
        setThemeColor,
        setIsAddingAccount,
        setUiScale,
        uiScale,
        streamFormat,
        setStreamFormat
    } = useAppStore();

    const [updateStatus, setUpdateStatus] = useState<'idle' | 'checking' | 'available' | 'not-available' | 'downloading' | 'downloaded' | 'error'>('idle');
    const [updateProgress, setUpdateProgress] = useState<number>(0);
    const [updateMessage, setUpdateMessage] = useState<string>('');
    const [appVersion, setAppVersion] = useState<string>('');

    useEffect(() => {
        if (!isElectron()) return;

        const unsubscribe = window.electron.ipcRenderer.on('update-status', (_event, status, info) => {
            setUpdateStatus(status);
            if (status === 'downloading' && info) {
                setUpdateProgress(info.percent);
            }
            if (status === 'error' && info) {
                setUpdateMessage(info);
            }
            if (status === 'available' && info) {
                setUpdateMessage(`Version ${info.version} available`);
            }
        });
        if (isElectron()) {
            window.electron.ipcRenderer.invoke('get-version').then(setAppVersion);
        }

        return () => {
            unsubscribe();
        };
    }, []);

    const checkForUpdates = async () => {
        if (!isElectron()) return;
        setUpdateStatus('checking');
        setUpdateMessage('');
        try {
            await window.electron.ipcRenderer.invoke('check-for-updates');
        } catch (error: any) {
            console.error('[Settings] Check for updates failed:', error);
            setUpdateStatus('error');
            setUpdateMessage(error.message || 'Failed to check for updates');
        }
    };

    const downloadUpdate = async () => {
        if (!isElectron()) return;
        try {
            await window.electron.ipcRenderer.invoke('download-update');
        } catch (error: any) {
            console.error('[Settings] Download failed:', error);
            setUpdateStatus('error');
            setUpdateMessage(error.message || 'Failed to start download');
        }
    };

    const installUpdate = () => {
        if (!isElectron()) return;
        window.electron.ipcRenderer.invoke('install-update');
    };

    return (
        <div className={`flex-1 h-full bg-[#0a0a0c] overflow-y-auto custom-scrollbar ${isMobile() ? 'p-6' : 'p-10'}`}>
            <div className="max-w-4xl mx-auto space-y-12">
                <header className="space-y-2">
                    <div className="flex items-center space-x-4">
                        <div className="w-12 h-12 bg-white/5 rounded-2xl flex items-center justify-center border border-white/10 shadow-2xl">
                            <SettingsIcon className="text-theme" size={24} />
                        </div>
                        <h1 className="text-4xl font-black text-white uppercase tracking-tighter italic">Settings</h1>
                    </div>
                    <p className="text-zinc-500 font-medium ml-16">Configure Nova IPTV for your perfect viewing experience</p>
                </header>

                <div className="grid gap-8">
                    {/* Accounts Section */}
                    <section className="glass-surface rounded-[32px] border border-white/5 overflow-hidden">
                        <div className="p-8 border-b border-white/5 flex items-center justify-between bg-gradient-to-r from-blue-600/5 to-transparent">
                            <div className="flex items-center space-x-4">
                                <div className="p-3 bg-blue-600/10 rounded-xl">
                                    <Users className="text-blue-500" size={20} />
                                </div>
                                <div>
                                    <h2 className="text-xl font-black text-white uppercase tracking-tight">Account Management</h2>
                                    <p className="text-xs font-bold text-zinc-500 uppercase tracking-widest mt-1">Manage multiple XStream playlists</p>
                                </div>
                            </div>
                        </div>

                        <div className="p-8 space-y-6">
                            <div className="grid gap-4">
                                {accounts.map((account) => (
                                    <div key={account.connectionName} className={`flex items-center justify-between p-4 rounded-2xl border transition-all ${session?.connectionName === account.connectionName ? 'bg-white/10 border-white/20' : 'bg-white/5 border-white/5 opacity-60'}`}>
                                        <div className="flex items-center space-x-4">
                                            <div className="w-10 h-10 bg-black/40 rounded-full flex items-center justify-center font-black text-lg italic text-white" style={{ color: session?.connectionName === account.connectionName ? 'var(--theme-primary)' : 'white' }}>
                                                {account.connectionName?.charAt(0).toUpperCase() || '?'}
                                            </div>
                                            <div>
                                                <h4 className="font-bold text-white">{account.connectionName}</h4>
                                                <p className="text-[10px] text-zinc-500 font-mono uppercase truncate max-w-[200px]">{account.url}</p>
                                            </div>
                                        </div>
                                        <div className="flex items-center space-x-2">
                                            {session?.connectionName !== account.connectionName && (
                                                <button
                                                    onClick={() => switchAccount(account.connectionName)}
                                                    className="px-4 py-2 bg-white/10 hover:bg-white/20 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all"
                                                >
                                                    Switch
                                                </button>
                                            )}
                                            <button
                                                onClick={() => removeAccount(account.connectionName)}
                                                className="p-2 text-zinc-500 hover:text-theme transition-colors"
                                            >
                                                <Trash2 size={16} />
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                            <button
                                onClick={() => setIsAddingAccount(true)}
                                className="w-full flex items-center justify-center space-x-3 p-4 bg-white/5 hover:bg-white/10 border border-dashed border-white/10 rounded-2xl text-zinc-400 hover:text-white transition-all group"
                            >
                                <Plus size={20} className="group-hover:rotate-90 transition-transform" />
                                <span className="font-bold uppercase tracking-widest text-xs">Add New Connection</span>
                            </button>
                        </div>
                    </section>

                    {/* Theme Customization */}
                    <section className="glass-surface rounded-[32px] border border-white/5 overflow-hidden">
                        <div className="p-8 border-b border-white/5 flex items-center justify-between bg-gradient-to-r from-purple-600/5 to-transparent">
                            <div className="flex items-center space-x-4">
                                <div className="p-3 bg-purple-600/10 rounded-xl">
                                    <Palette className="text-purple-500" size={20} />
                                </div>
                                <div>
                                    <h2 className="text-xl font-black text-white uppercase tracking-tight">Appearance</h2>
                                    <p className="text-xs font-bold text-zinc-500 uppercase tracking-widest mt-1">Customize your brand identity</p>
                                </div>
                            </div>
                        </div>

                        <div className="p-8 space-y-8">
                            <div className="space-y-4">
                                <h3 className="text-white font-black uppercase tracking-widest text-xs italic">Brand Color</h3>
                                <div className="flex flex-wrap gap-4">
                                    {[
                                        { name: 'Nova Red', color: '#dc2626' },
                                        { name: 'Electric Blue', color: '#2563eb' },
                                        { name: 'Emerald', color: '#059669' },
                                        { name: 'Vibrant Orange', color: '#ea580c' },
                                        { name: 'Amethyst', color: '#9333ea' },
                                        { name: 'Cyberpunk Pink', color: '#db2777' },
                                    ].map((c) => (
                                        <button
                                            key={c.color}
                                            onClick={() => setThemeColor(c.color)}
                                            className={`group relative flex items-center space-x-3 p-3 rounded-2xl border transition-all ${themeColor === c.color ? 'bg-white/10 border-white/20 shadow-[0_0_20px_rgba(255,255,255,0.05)]' : 'bg-white/5 border-white/5 hover:border-white/10'}`}
                                        >
                                            <div
                                                className="w-8 h-8 rounded-xl shadow-lg transition-transform group-hover:scale-110"
                                                style={{ backgroundColor: c.color }}
                                            />
                                            <span className="text-[10px] font-black uppercase tracking-widest pr-2">{c.name}</span>
                                            {themeColor === c.color && (
                                                <div className="absolute -top-1 -right-1 w-3 h-3 bg-white rounded-full flex items-center justify-center">
                                                    <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: c.color }} />
                                                </div>
                                            )}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="space-y-6 pt-4 border-t border-white/5">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <h3 className="text-white font-black uppercase tracking-widest text-xs italic">Display Resolution (UI Scale)</h3>
                                        <p className="text-[10px] font-medium text-zinc-500 uppercase tracking-widest mt-1">Adjust the overall size of the interface for bigger screens.</p>
                                    </div>
                                    <div className="px-4 py-2 bg-theme/10 rounded-xl border border-theme/20">
                                        <span className="text-theme font-black text-xs uppercase italic">{Math.round(uiScale * 100)}%</span>
                                    </div>
                                </div>

                                <div className="space-y-4">
                                    <input
                                        type="range"
                                        min="0.8"
                                        max="1.2"
                                        step="0.05"
                                        value={uiScale}
                                        onChange={(e) => setUiScale(parseFloat(e.target.value))}
                                        className="w-full h-2 bg-white/5 rounded-full appearance-none cursor-pointer accent-theme hover:bg-white/10 transition-all border border-white/5"
                                    />
                                    <div className="flex items-center justify-between px-1">
                                        <div className="flex flex-col items-start space-y-1">
                                            <span className="text-[10px] font-black text-zinc-600 uppercase">Condensed</span>
                                            <span className="text-[8px] font-bold text-zinc-700 uppercase">80%</span>
                                        </div>
                                        <div className="flex flex-col items-center space-y-1">
                                            <span className="text-[10px] font-black text-zinc-500 uppercase">Standard</span>
                                            <span className="text-[8px] font-bold text-zinc-700 uppercase">100%</span>
                                        </div>
                                        <div className="flex flex-col items-end space-y-1">
                                            <span className="text-[10px] font-black text-zinc-600 uppercase">Large</span>
                                            <span className="text-[8px] font-bold text-zinc-700 uppercase">120%</span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </section>

                    {/* Content Section */}
                    <section className="glass-surface rounded-[32px] border border-white/5 overflow-hidden">
                        <div className="p-8 border-b border-white/5 flex items-center justify-between bg-gradient-to-r from-theme/5 to-transparent">
                            <div className="flex items-center space-x-4">
                                <div className="p-3 bg-theme/10 rounded-xl" style={{ backgroundColor: 'var(--theme-primary)1a' }}>
                                    <Globe className="text-theme" size={20} />
                                </div>
                                <div>
                                    <h2 className="text-xl font-black text-white uppercase tracking-tight">Content Filtering</h2>
                                    <p className="text-xs font-bold text-zinc-500 uppercase tracking-widest mt-1">Language & Regional settings</p>
                                </div>
                            </div>
                        </div>

                        <div className="p-8 space-y-8">
                            <div className="flex items-center justify-between group">
                                <div className="space-y-1">
                                    <div className="flex items-center space-x-2">
                                        <h3 className="text-white font-black uppercase tracking-widest text-sm italic">Filter Non-Latin Alphabets</h3>
                                        <span className="text-[8px] font-black px-1.5 py-0.5 bg-theme text-white rounded" style={{ backgroundColor: 'var(--theme-primary)' }}>BETA</span>
                                    </div>
                                    <p className="text-zinc-500 text-xs font-medium max-w-md italic uppercase">
                                        Hide content with titles written in non-Latin scripts (e.g., Arabic, Cyrillic, Japanese, Chinese).
                                    </p>
                                </div>
                                <button
                                    onClick={() => setLatinOnly(!latinOnly)}
                                    className={`relative w-16 h-8 rounded-full transition-all duration-500 border overflow-hidden ${latinOnly ? 'border-transparent shadow-[0_0_20px_rgba(255,255,255,0.1)]' : 'bg-white/5 border-white/10'}`}
                                    style={{ backgroundColor: latinOnly ? 'var(--theme-primary)' : 'transparent' }}
                                >
                                    <div className={`absolute top-1 left-1 w-6 h-6 rounded-full bg-white transition-all duration-500 transform ${latinOnly ? 'translate-x-8 shadow-lg' : 'translate-x-0'}`} />
                                </button>
                            </div>
                        </div>
                    </section>

                    {/* Player Preferences Section */}
                    <section className="glass-surface rounded-[32px] border border-white/5 overflow-hidden">
                        <div className="p-8 border-b border-white/5 flex items-center justify-between bg-gradient-to-r from-orange-600/5 to-transparent">
                            <div className="flex items-center space-x-4">
                                <div className="p-3 bg-orange-600/10 rounded-xl">
                                    <Zap className="text-orange-500" size={20} />
                                </div>
                                <div>
                                    <h2 className="text-xl font-black text-white uppercase tracking-tight">Player Preferences</h2>
                                    <p className="text-xs font-bold text-zinc-500 uppercase tracking-widest mt-1">Configure streaming behavior</p>
                                </div>
                            </div>
                        </div>

                        <div className="p-8 space-y-8">
                            <div className="flex items-center justify-between group">
                                <div className="space-y-1">
                                    <h3 className="text-white font-black uppercase tracking-widest text-sm italic">Stream Format</h3>
                                    <p className="text-zinc-500 text-xs font-medium max-w-md italic uppercase">
                                        Choose between HLS (.m3u8) for better stability or MPEGTS (.ts) for lower latency.
                                    </p>
                                </div>
                                <div className="flex bg-white/5 p-1 rounded-2xl border border-white/10">
                                    <button
                                        onClick={() => setStreamFormat('ts')}
                                        className={`px-6 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${streamFormat === 'ts' ? 'bg-theme text-white shadow-lg' : 'text-zinc-500 hover:text-white'}`}
                                        style={streamFormat === 'ts' ? { backgroundColor: 'var(--theme-primary)' } : {}}
                                    >
                                        MPEGTS (.ts)
                                    </button>
                                    <button
                                        onClick={() => setStreamFormat('m3u8')}
                                        className={`px-6 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${streamFormat === 'm3u8' ? 'bg-theme text-white shadow-lg' : 'text-zinc-500 hover:text-white'}`}
                                        style={streamFormat === 'm3u8' ? { backgroundColor: 'var(--theme-primary)' } : {}}
                                    >
                                        HLS (.m3u8)
                                    </button>
                                </div>
                            </div>
                        </div>
                    </section>

                    {/* Update Management Section */}
                    {isElectron() && (
                        <section className="glass-surface rounded-[32px] border border-white/5 overflow-hidden">
                            <div className="p-8 border-b border-white/5 flex items-center justify-between bg-gradient-to-r from-teal-600/5 to-transparent">
                                <div className="flex items-center space-x-4">
                                    <div className="p-3 bg-teal-600/10 rounded-xl">
                                        <RefreshCcw className={`text-teal-500 ${updateStatus === 'checking' ? 'animate-spin' : ''}`} size={20} />
                                    </div>
                                    <div>
                                        <h2 className="text-xl font-black text-white uppercase tracking-tight">Software Updates</h2>
                                        <p className="text-xs font-bold text-zinc-500 uppercase tracking-widest mt-1">Keep Nova IPTV up to date</p>
                                    </div>
                                </div>
                            </div>

                            <div className="p-8 space-y-6">
                                <div className="flex items-center justify-between p-6 bg-white/5 border border-white/5 rounded-[24px]">
                                    <div className="flex items-center space-x-4">
                                        {updateStatus === 'idle' && <RefreshCcw className="text-zinc-500" size={24} />}
                                        {updateStatus === 'checking' && <RefreshCcw className="text-blue-500 animate-spin" size={24} />}
                                        {updateStatus === 'available' && <Download className="text-theme animate-bounce" size={24} />}
                                        {updateStatus === 'not-available' && <CheckCircle2 className="text-emerald-500" size={24} />}
                                        {updateStatus === 'downloading' && <div className="relative w-6 h-6 border-2 border-zinc-700 rounded-full flex items-center justify-center">
                                            <div className="absolute inset-0 border-2 border-theme rounded-full border-t-transparent animate-spin" />
                                        </div>}
                                        {updateStatus === 'downloaded' && <CheckCircle2 className="text-emerald-500" size={24} />}
                                        {updateStatus === 'error' && <AlertCircle className="text-red-500" size={24} />}

                                        <div>
                                            <h4 className="text-white font-black uppercase tracking-tight">
                                                {updateStatus === 'idle' && 'No update check performed'}
                                                {updateStatus === 'checking' && 'Checking for updates...'}
                                                {updateStatus === 'available' && 'New Update Available'}
                                                {updateStatus === 'not-available' && 'You are up to date!'}
                                                {updateStatus === 'downloading' && 'Downloading Update...'}
                                                {updateStatus === 'downloaded' && 'Update Ready to Install'}
                                                {updateStatus === 'error' && 'Check Failed'}
                                            </h4>
                                            <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest mt-0.5">
                                                {updateStatus === 'idle' && 'Click the button to scan for new versions'}
                                                {updateStatus === 'not-available' && 'Running Nova Engine v2.4.1'}
                                                {updateStatus === 'available' && updateMessage}
                                                {updateStatus === 'downloading' && `${Math.round(updateProgress)}% completed`}
                                                {updateStatus === 'error' && updateMessage}
                                                {updateStatus === 'downloaded' && 'Restart the app to apply the update'}
                                            </p>
                                        </div>
                                    </div>

                                    <div className="flex items-center space-x-3">
                                        {updateStatus === 'available' && (
                                            <button
                                                onClick={downloadUpdate}
                                                className="px-6 py-2.5 bg-theme text-white rounded-xl text-[10px] font-black uppercase tracking-widest hover:brightness-110 transition-all flex items-center space-x-2"
                                                style={{ backgroundColor: 'var(--theme-primary)' }}
                                            >
                                                <Download size={14} />
                                                <span>Download Now</span>
                                            </button>
                                        )}
                                        {updateStatus === 'downloaded' && (
                                            <button
                                                onClick={installUpdate}
                                                className="px-6 py-2.5 bg-emerald-600 text-white rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-emerald-500 transition-all flex items-center space-x-2"
                                            >
                                                <RefreshCcw size={14} />
                                                <span>Restart to Install</span>
                                            </button>
                                        )}
                                        {(updateStatus === 'idle' || updateStatus === 'not-available' || updateStatus === 'error' || updateStatus === 'checking') && (
                                            <button
                                                onClick={checkForUpdates}
                                                disabled={updateStatus === 'checking'}
                                                className="px-6 py-2.5 bg-white/10 hover:bg-white/20 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-2"
                                            >
                                                <RefreshCcw size={14} className={updateStatus === 'checking' ? 'animate-spin' : ''} />
                                                <span>{updateStatus === 'checking' ? 'Checking...' : 'Check for Updates'}</span>
                                            </button>
                                        )}
                                    </div>
                                </div>

                                {updateStatus === 'downloading' && (
                                    <div className="w-full bg-white/5 rounded-full h-1.5 overflow-hidden">
                                        <div
                                            className="h-full bg-theme transition-all duration-300"
                                            style={{ width: `${updateProgress}%`, backgroundColor: 'var(--theme-primary)' }}
                                        />
                                    </div>
                                )}
                            </div>
                        </section>
                    )}
                </div>

                <footer className="pt-20 pb-10 flex flex-col items-center space-y-4 border-t border-white/5">
                    <div className="flex items-center space-x-3 text-zinc-800">
                        <Zap size={16} />
                        <span className="text-[10px] font-black uppercase tracking-[0.5em]">Nova Engine v{appVersion || '...'}</span>
                    </div>
                </footer>
            </div>
        </div>
    );
};

export default Settings;
