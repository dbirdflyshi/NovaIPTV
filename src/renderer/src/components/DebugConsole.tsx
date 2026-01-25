import React, { useState, useEffect, useRef } from 'react';
import { X, RefreshCw, Terminal } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface DebugConsoleProps {
    isOpen: boolean;
    onClose: () => void;
}

const DebugConsole: React.FC<DebugConsoleProps> = ({ isOpen, onClose }) => {
    const [logs, setLogs] = useState<string>('Initializing debugger...');
    const [isLoading, setIsLoading] = useState(false);
    const [version, setVersion] = useState<string>('v1.0.x-debug');
    const scrollRef = useRef<HTMLDivElement>(null);

    const fetchLogs = async () => {
        setIsLoading(true);
        try {
            // @ts-ignore
            const remoteLogs = await window.electron.ipcRenderer.invoke('get-logs');
            setLogs(remoteLogs || 'No logs available.');
        } catch (error: any) {
            setLogs(`Failed to fetch logs: ${error.message}`);
        } finally {
            setIsLoading(false);
        }
    };

    const fetchVersion = async () => {
        try {
            // @ts-ignore
            const v = await window.electron.ipcRenderer.invoke('get-version');
            setVersion(`v${v}-debug`);
        } catch (e) {
            console.error('Failed to fetch version', e);
        }
    };

    useEffect(() => {
        if (isOpen) {
            fetchVersion();
            fetchLogs();
            const interval = setInterval(fetchLogs, 5000);
            return () => clearInterval(interval);
        }
        return undefined;
    }, [isOpen]);

    useEffect(() => {
        if (scrollRef.current) {
            scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        }
    }, [logs]);

    if (!isOpen) return null;

    return (
        <AnimatePresence>
            <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 20 }}
                className="fixed inset-4 z-[9999] bg-zinc-900/95 backdrop-blur-xl border border-white/10 rounded-2xl flex flex-col shadow-2xl overflow-hidden"
            >
                {/* Header */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-zinc-800/50">
                    <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-theme/20 flex items-center justify-center">
                            <Terminal size={18} className="text-theme" />
                        </div>
                        <div>
                            <h2 className="text-sm font-black uppercase tracking-widest text-white">Diagnostic Console</h2>
                            <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-tighter italic">Nova IPTV {version}</p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            onClick={fetchLogs}
                            className="p-2 text-zinc-400 hover:text-white hover:bg-white/5 rounded-lg transition-all"
                            title="Refresh Logs"
                        >
                            <RefreshCw size={18} className={isLoading ? 'animate-spin' : ''} />
                        </button>
                        <button
                            onClick={onClose}
                            className="p-2 text-zinc-400 hover:text-white hover:bg-white/5 rounded-lg transition-all"
                        >
                            <X size={18} />
                        </button>
                    </div>
                </div>

                {/* Log Content */}
                <div
                    ref={scrollRef}
                    className="flex-1 overflow-y-auto p-6 font-mono text-[11px] leading-relaxed text-zinc-300 selection:bg-theme/30"
                >
                    <pre className="whitespace-pre-wrap break-all uppercase tracking-tight">
                        {logs}
                    </pre>
                </div>

                {/* Footer */}
                <div className="px-6 py-3 border-t border-white/10 bg-black/40 flex items-center justify-between">
                    <div className="flex gap-4">
                        <div className="flex items-center gap-1.5">
                            <div className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
                            <span className="text-[9px] font-black text-zinc-500 uppercase">Live Stream Connected</span>
                        </div>
                    </div>
                    <span className="text-[9px] font-black text-zinc-600 uppercase italic">Confidential Diagnostic Data - Developer Mode Only</span>
                </div>
            </motion.div>
        </AnimatePresence>
    );
};

export default DebugConsole;
