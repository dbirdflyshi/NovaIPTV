import React from 'react';
import { Search, X } from 'lucide-react';
import Sidebar from './Sidebar';
import { useAppStore } from '../store/useAppStore';
import { filterByLatin } from '../utils/stringUtils';
import PlayerModal from './PlayerModal';
import DetailsModal from './DetailsModal';
import { ChannelCard } from './ChannelCard';
import { MovieCard } from './MovieRail';
import { isMobile } from '../utils/platform';
import BottomNav from '@renderer/components/BottomNav';
import MiniPlayer from './MiniPlayer';

interface LayoutProps {
    children: React.ReactNode;
}

const SearchResults: React.FC = () => {
    const {
        searchQuery,
        allLiveStreams,
        allVodStreams,
        allSeriesStreams,
        setActiveStream,
        setDetailsItem,
        client,
        latinOnly
    } = useAppStore();

    const filteredLive = React.useMemo(() => {
        const query = searchQuery.toLowerCase();
        const filtered = allLiveStreams.filter(s =>
            s.name.toLowerCase().includes(query) ||
            s.num?.toString().includes(query)
        );
        return filterByLatin(filtered, latinOnly).slice(0, 30);
    }, [allLiveStreams, searchQuery, latinOnly]);

    const filteredMovies = React.useMemo(() => {
        const query = searchQuery.toLowerCase();
        const filtered = allVodStreams.filter(s => s.name.toLowerCase().includes(query));
        return filterByLatin(filtered, latinOnly).slice(0, 30);
    }, [allVodStreams, searchQuery, latinOnly]);

    const filteredSeries = React.useMemo(() => {
        const query = searchQuery.toLowerCase();
        const filtered = allSeriesStreams.filter(s => s.name.toLowerCase().includes(query));
        return filterByLatin(filtered, latinOnly).slice(0, 30);
    }, [allSeriesStreams, searchQuery, latinOnly]);

    if (!searchQuery) return null;

    return (
        <div className="flex-1 overflow-y-auto overflow-x-hidden p-8 space-y-12 bg-[#0a0a0c] custom-scrollbar">
            <div className="space-y-4 pt-12">
                <h3 className="text-zinc-500 font-bold uppercase tracking-widest text-xs">Search Results for "{searchQuery}"</h3>
                <div className="h-px bg-white/5 w-full" />
            </div>

            {filteredLive.length > 0 && (
                <section className="space-y-10">
                    <div className="flex items-center space-x-4">
                        <div className="w-12 h-1 bg-theme rounded-full" />
                        <h4 className="text-3xl font-black italic tracking-tighter uppercase text-white">Live TV</h4>
                    </div>
                    <div className="grid gap-6" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))' }}>
                        {filteredLive.map(chan => (
                            <ChannelCard
                                key={chan.stream_id}
                                channel={chan}
                                onSelect={() => setActiveStream({
                                    url: client?.getLiveStreamUrl(chan.stream_id) || '',
                                    title: chan.name,
                                    type: 'live',
                                    streamId: chan.stream_id
                                })}
                            />
                        ))}
                    </div>
                </section>
            )}

            {filteredMovies.length > 0 && (
                <section className="space-y-10">
                    <div className="flex items-center space-x-4">
                        <div className="w-12 h-1 bg-blue-600 rounded-full" />
                        <h4 className="text-3xl font-black italic tracking-tighter uppercase text-white">Movies</h4>
                    </div>
                    <div className="grid gap-8" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))' }}>
                        {filteredMovies.map(m => (
                            <MovieCard
                                key={m.stream_id}
                                item={{
                                    id: m.stream_id,
                                    title: m.name,
                                    image: m.stream_icon,
                                    rating: m.rating,
                                    year: m.added
                                }}
                                onSelect={() => setDetailsItem(m, 'movies')}
                            />
                        ))}
                    </div>
                </section>
            )}

            {filteredSeries.length > 0 && (
                <section className="space-y-10">
                    <div className="flex items-center space-x-4">
                        <div className="w-12 h-1 bg-purple-600 rounded-full" />
                        <h4 className="text-3xl font-black italic tracking-tighter uppercase text-white">Series</h4>
                    </div>
                    <div className="grid gap-8" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))' }}>
                        {filteredSeries.map(s => (
                            <MovieCard
                                key={s.series_id}
                                item={{
                                    id: s.series_id,
                                    title: s.name,
                                    image: s.cover,
                                    rating: s.rating,
                                    year: s.last_modified
                                }}
                                onSelect={() => setDetailsItem(s, 'series')}
                            />
                        ))}
                    </div>
                </section>
            )}

            {filteredLive.length === 0 && filteredMovies.length === 0 && filteredSeries.length === 0 && (
                <div className="flex flex-col items-center justify-center py-32 text-center space-y-6">
                    <div className="w-24 h-24 bg-white/5 rounded-full flex items-center justify-center text-zinc-800 border border-white/5">
                        <Search size={48} />
                    </div>
                    <div>
                        <h3 className="text-2xl font-black uppercase tracking-tighter">No results found</h3>
                        <p className="text-zinc-500 font-medium">Try searching for a different frequency or title</p>
                    </div>
                </div>
            )}
        </div>
    );
};

const Layout: React.FC<LayoutProps> = ({ children }) => {
    const { searchQuery, setSearchQuery, selectedItemForDetails, setDetailsItem, uiScale } = useAppStore();

    return (
        <div
            className="flex bg-[#0a0a0c] text-white overflow-hidden transition-all duration-300"
            style={{
                transform: `scale(${uiScale})`,
                transformOrigin: 'top left',
                width: `${100 / (uiScale || 1)}vw`,
                height: `${100 / (uiScale || 1)}vh`
            }}
        >
            {!isMobile() && <Sidebar />}
            <main className="flex-1 flex flex-col overflow-hidden relative">
                {/* Global Top Bar */}
                <header className={`border-b border-white/5 bg-[#0a0a0c]/80 backdrop-blur-xl flex items-center justify-between z-50 shrink-0 ${isMobile() ? 'h-16 px-4' : 'h-20 px-8'}`}>
                    <div className="flex items-center space-x-6 md:space-x-12 flex-1">
                        <div className="flex items-center space-x-3">
                            <span className="text-xl font-black tracking-tighter text-white italic">NOVA <span className="text-theme">IPTV</span></span>
                        </div>

                        <div className="relative group flex-1 max-w-[500px]">
                            <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                                <Search size={isMobile() ? 14 : 16} className="text-zinc-500 group-focus-within:text-theme transition-colors" />
                            </div>
                            <input
                                autoFocus={false}
                                type="text"
                                placeholder={isMobile() ? "Search..." : "Search Live TV, Movies, or Series..."}
                                className={`bg-white/5 border border-white/10 rounded-2xl text-white placeholder-zinc-600 focus:outline-none focus:border-theme/50 focus:ring-1 focus:ring-theme/50 transition-all font-medium w-full ${isMobile() ? 'py-2.5 pl-10 pr-10 text-xs' : 'py-3 pl-12 pr-12 text-sm'}`}
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                            />
                            {searchQuery && (
                                <button
                                    onClick={() => setSearchQuery('')}
                                    className="absolute inset-y-0 right-0 pr-4 flex items-center text-zinc-500 hover:text-white transition-colors"
                                >
                                    <X size={18} />
                                </button>
                            )}
                        </div>
                    </div>

                    <div className="flex items-center space-x-4">
                        {/* Status indicator removed per user request */}
                    </div>
                </header>

                <div className={`flex-1 relative overflow-hidden flex flex-col ${isMobile() ? 'pb-20' : ''}`}>
                    {searchQuery ? (
                        <SearchResults />
                    ) : (
                        <div className="flex-1 overflow-y-auto overflow-x-hidden custom-scrollbar">
                            {children}
                        </div>
                    )}
                </div>
            </main>
            <PlayerModal />
            <DetailsModal
                isOpen={!!selectedItemForDetails}
                onClose={() => setDetailsItem(null, 'movies')}
                item={selectedItemForDetails?.item}
                type={selectedItemForDetails?.type || 'movies'}
            />
            <MiniPlayer />
            {isMobile() && <BottomNav />}
        </div>
    );
};

export default Layout;
