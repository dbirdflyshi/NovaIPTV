import React, { useState, useMemo, useEffect } from 'react';
import { Search, ChevronLeft, ChevronRight, Play } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { filterByLatin } from '../utils/stringUtils';
import { LiveStream } from '../types/iptv';

interface GuideSidebarProps {
    isOpen: boolean;
    onClose: () => void;
}

const GuideSidebar: React.FC<GuideSidebarProps> = ({ isOpen, onClose }) => {
    const {
        allLiveStreams,
        activeStream,
        setActiveStream,
        client,
        latinOnly,
        isGuideOpen,
        toggleGuide
    } = useAppStore();

    const [searchQuery, setSearchQuery] = useState('');
    const [epgData, setEpgData] = useState<Record<number, any>>({});

    // Filter channels based on search and latin settings
    const filteredChannels = useMemo(() => {
        let base = allLiveStreams;

        // If we have an active stream, maybe only show its category?
        // User said: "list of channels in the current category the active stream belongs to"
        // We'll need to find the category of the active stream.

        if (activeStream?.streamId) {
            const activeChan = allLiveStreams.find(s => s.stream_id === activeStream.streamId);
            if (activeChan?.category_id) {
                base = allLiveStreams.filter(s => s.category_id === activeChan.category_id);
            }
        }

        if (searchQuery.trim()) {
            const query = searchQuery.toLowerCase();
            base = allLiveStreams.filter(s =>
                s.name.toLowerCase().includes(query) ||
                s.num?.toString().includes(query)
            );
        }

        return filterByLatin(base, latinOnly);
    }, [allLiveStreams, activeStream, searchQuery, latinOnly]);

    // Fetch EPG for visible channels
    useEffect(() => {
        if (!isOpen || !client) return;

        const fetchEPG = async () => {
            const visible = filteredChannels.slice(0, 20);
            for (const chan of visible) {
                if (!epgData[chan.stream_id]) {
                    try {
                        const epg = await client.getShortEPG(chan.stream_id);
                        if (epg?.epg_listings?.[0]) {
                            setEpgData(prev => ({ ...prev, [chan.stream_id]: epg.epg_listings[0] }));
                        }
                    } catch (e) { }
                }
            }
        };

        fetchEPG();
    }, [isOpen, filteredChannels, client]);

    const handleSelect = (chan: LiveStream) => {
        if (!client) return;
        setActiveStream({
            url: client.getLiveStreamUrl(chan.stream_id),
            title: chan.name,
            type: 'live',
            streamId: chan.stream_id
        });
    };

    return (
        <>
            {/* Toggle Button (Half Circle Chevron) */}
            <button
                onClick={toggleGuide}
                className={`fixed left-0 top-1/2 -translate-y-1/2 z-[60] w-8 h-16 bg-white/10 hover:bg-theme backdrop-blur-xl border border-white/10 border-l-0 rounded-r-full flex items-center justify-center transition-all group ${isOpen ? 'translate-x-[400px]' : 'translate-x-0'}`}
                title={isOpen ? "Close Guide" : "Open Guide"}
            >
                {isOpen ? <ChevronLeft size={20} /> : <ChevronRight size={20} className="group-hover:translate-x-0.5 transition-transform" />}
            </button>

            {/* Sidebar Content */}
            <div className={`fixed left-0 top-0 bottom-0 z-50 w-[400px] bg-[#0a0a0c]/95 backdrop-blur-2xl border-r border-white/10 flex flex-col transition-transform duration-500 ease-out shadow-[20px_0_50px_rgba(0,0,0,0.5)] ${isOpen ? 'translate-x-0' : '-translate-x-full'}`}>
                {/* Search Header */}
                <div className="p-6 border-b border-white/5 space-y-4">
                    <div className="flex items-center justify-between">
                        <h2 className="text-xl font-black italic uppercase tracking-tighter text-white">Live Guide</h2>
                        <button onClick={toggleGuide} className="text-zinc-500 hover:text-white transition-colors">
                            <ChevronLeft size={20} />
                        </button>
                    </div>
                    <div className="relative group">
                        <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                            <Search size={16} className="text-zinc-500 group-focus-within:text-theme transition-colors" />
                        </div>
                        <input
                            type="text"
                            placeholder="Search guide..."
                            className="w-full bg-white/5 border border-white/10 rounded-xl py-2.5 pl-12 pr-4 text-sm focus:outline-none focus:border-theme/50 transition-all font-medium"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                        />
                    </div>
                </div>

                {/* Channel List */}
                <div className="flex-1 overflow-y-auto custom-scrollbar p-4 space-y-2">
                    {filteredChannels.length > 0 ? filteredChannels.map(chan => {
                        const isCurrent = activeStream?.streamId === chan.stream_id;
                        const epg = epgData[chan.stream_id];

                        return (
                            <button
                                key={chan.stream_id}
                                onClick={() => handleSelect(chan)}
                                className={`w-full flex items-center p-3 rounded-2xl transition-all border text-left group ${isCurrent ? 'bg-theme/20 border-theme/40' : 'bg-white/5 border-white/5 hover:bg-white/10 hover:border-white/10'}`}
                            >
                                {/* Channel Icon */}
                                <div className="w-12 h-12 shrink-0 bg-black/40 rounded-xl overflow-hidden mr-4 flex items-center justify-center border border-white/5 group-hover:border-white/10 transition-colors relative">
                                    {chan.stream_icon ? (
                                        <img src={chan.stream_icon} className="w-8 h-8 object-contain" alt="" />
                                    ) : (
                                        <Play size={16} className="text-zinc-700" />
                                    )}
                                    {isCurrent && (
                                        <div className="absolute inset-0 bg-theme/20 flex items-center justify-center">
                                            <div className="w-1.5 h-1.5 bg-theme rounded-full animate-ping" />
                                        </div>
                                    )}
                                </div>

                                {/* Channel Info */}
                                <div className="flex-1 min-w-0">
                                    <div className="flex justify-between items-start mb-0.5">
                                        <h4 className={`text-sm font-black uppercase tracking-tight truncate ${isCurrent ? 'text-white' : 'text-zinc-300'}`}>
                                            {chan.name}
                                        </h4>
                                        {epg && (
                                            <span className="text-[10px] font-black text-zinc-500 ml-2">
                                                {new Date(epg.start).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                            </span>
                                        )}
                                    </div>

                                    <div className="space-y-1.5">
                                        <p className={`text-[10px] font-bold truncate ${isCurrent ? 'text-theme' : 'text-zinc-500'}`}>
                                            {epg?.title || 'No Information Available'}
                                        </p>

                                        {/* Progress Bar (Sample logic) */}
                                        {epg && (
                                            <div className="w-full h-1 bg-white/5 rounded-full overflow-hidden">
                                                <div className="h-full bg-theme w-1/3" />
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </button>
                        );
                    }) : (
                        <div className="text-center py-20 opacity-20 italic">
                            <Search size={40} className="mx-auto mb-4" />
                            <p className="text-xs font-black uppercase tracking-widest">No matching channels</p>
                        </div>
                    )}
                </div>
            </div>

            {/* Click overlap to close */}
            {isOpen && (
                <div
                    className="fixed inset-0 z-40 bg-black/20"
                    onClick={onClose}
                />
            )}
        </>
    );
};

export default GuideSidebar;
