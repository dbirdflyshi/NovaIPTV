import React, { useEffect, useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Calendar, Clock, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

const EPGChart: React.FC = () => {
    const { activeStream, isEPGOpen, toggleEPG, client } = useAppStore();
    const [epgListings, setEpgListings] = useState<any[]>([]);
    const [isLoading, setIsLoading] = useState(false);

    useEffect(() => {
        if (!isEPGOpen || !activeStream?.streamId || !client) return;

        const fetchEPG = async () => {
            setIsLoading(true);
            try {
                const data = await client.getShortEPG(activeStream.streamId!);
                if (data?.epg_listings) {
                    setEpgListings(data.epg_listings);
                }
            } catch (error) {
                console.error('Failed to fetch EPG', error);
            } finally {
                setIsLoading(false);
            }
        };

        fetchEPG();
    }, [isEPGOpen, activeStream, client]);

    if (!activeStream) return null;

    return (
        <AnimatePresence>
            {isEPGOpen && (
                <motion.div
                    initial={{ opacity: 0, y: 100 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 100 }}
                    className="fixed bottom-0 left-0 right-0 z-[100] bg-black/40 backdrop-blur-3xl border-t border-white/10 p-8 shadow-[0_-20px_50px_rgba(0,0,0,0.8)]"
                >
                    <div className="max-w-7xl mx-auto space-y-6">
                        {/* Header */}
                        <div className="flex items-center justify-between">
                            <div className="flex items-center space-x-4">
                                <div className="p-3 bg-theme rounded-2xl shadow-lg shadow-theme/20">
                                    <Calendar className="text-white" size={24} />
                                </div>
                                <div>
                                    <h2 className="text-2xl font-black italic uppercase tracking-tighter text-white">Live Schedule</h2>
                                    <p className="text-zinc-500 font-bold text-xs uppercase tracking-widest">{activeStream.title}</p>
                                </div>
                            </div>
                            <button
                                onClick={toggleEPG}
                                className="p-3 bg-white/5 hover:bg-white/10 text-white rounded-full transition-all border border-white/5"
                            >
                                <X size={24} />
                            </button>
                        </div>

                        {/* Chart Area */}
                        <div className="relative">
                            {isLoading ? (
                                <div className="h-48 flex items-center justify-center">
                                    <div className="w-8 h-8 border-4 border-theme border-t-transparent rounded-full animate-spin" />
                                </div>
                            ) : epgListings.length > 0 ? (
                                <div className="flex space-x-4 overflow-x-auto pb-4 custom-scrollbar">
                                    {epgListings.map((prog, i) => {
                                        const startTime = new Date(prog.start);
                                        const endTime = new Date(prog.end);
                                        const duration = (endTime.getTime() - startTime.getTime()) / (1000 * 60);
                                        const isCurrent = startTime <= new Date() && endTime >= new Date();

                                        return (
                                            <div
                                                key={i}
                                                className={`min-w-[300px] p-6 rounded-3xl border transition-all flex flex-col justify-between ${isCurrent ? 'bg-theme/20 border-theme/40 ring-1 ring-theme/20' : 'bg-white/5 border-white/5'}`}
                                            >
                                                <div className="space-y-2">
                                                    <div className="flex items-center space-x-2 text-[10px] font-black uppercase tracking-widest text-zinc-500">
                                                        <Clock size={12} />
                                                        <span>
                                                            {startTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} - {endTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                                        </span>
                                                        {isCurrent && <span className="ml-auto text-theme animate-pulse">Live Now</span>}
                                                    </div>
                                                    <h3 className={`font-black uppercase tracking-tight text-lg leading-tight ${isCurrent ? 'text-white' : 'text-zinc-300'}`}>
                                                        {prog.title}
                                                    </h3>
                                                </div>

                                                <div className="mt-8 space-y-3">
                                                    <p className="text-[10px] font-bold text-zinc-500 line-clamp-2 uppercase tracking-wide">
                                                        {prog.description || 'Detailed program information is not available at this time.'}
                                                    </p>
                                                    <div className="flex items-center justify-between text-[10px] font-black uppercase text-zinc-600">
                                                        <span>{duration} Minutes</span>
                                                        <span className="italic">{startTime.toLocaleDateString()}</span>
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            ) : (
                                <div className="h-48 flex flex-col items-center justify-center text-center opacity-20 italic">
                                    <Clock size={48} className="mb-4" />
                                    <p className="text-sm font-black uppercase tracking-[0.2em]">No Schedule Available</p>
                                </div>
                            )}
                        </div>
                    </div>
                </motion.div>
            )}
        </AnimatePresence>
    );
};

export default EPGChart;
