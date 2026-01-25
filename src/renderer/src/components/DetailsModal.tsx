import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Play, Star, Loader2 } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
// Utility imports removed as they were unused

// cn utility removed as it was unused in final version

interface DetailsModalProps {
    isOpen: boolean;
    onClose: () => void;
    item: any;
    type: 'movies' | 'series';
}

const DetailsModal: React.FC<DetailsModalProps> = ({ isOpen, onClose, item, type }) => {
    const { client, setActiveStream } = useAppStore();
    const [seriesInfo, setSeriesInfo] = useState<any>(null);
    const [movieInfo, setMovieInfo] = useState<any>(null);
    const [imdbData, setImdbData] = useState<any>(null);
    const [selectedSeason, setSelectedSeason] = useState<number | null>(null);
    const [isLoading, setIsLoading] = useState(false);

    useEffect(() => {
        if (isOpen && item && client) {
            const fetchData = async () => {
                setIsLoading(true);
                try {
                    let movieInfoData: any = null;
                    let imdbId = item.imdb_id;

                    if (type === 'series') {
                        const info = await (client as any).getSeriesInfo(item.id || item.series_id);
                        if (info?.seasons) {
                            info.seasons = info.seasons.filter((s: any) => info.episodes?.[s.season_number]?.length > 0);
                        }
                        setSeriesInfo(info);
                        if (info?.seasons?.length > 0) {
                            setSelectedSeason(info.seasons[0].season_number || 1);
                        }
                        imdbId = info?.info?.imdb_id;
                    } else {
                        // For movies, we MUST fetch movie info to get the imdb_id
                        movieInfoData = await (client as any).getMovieInfo(item.id) as any;
                        setMovieInfo(movieInfoData);
                        imdbId = movieInfoData?.info?.imdb_id || item.imdb_id;
                    }

                    if (imdbId || item.name || item.title) {
                        const tmdbData = await client.getTmdbData(imdbId, item.name || item.title, type === 'series' ? 'tv' : 'movie');
                        setImdbData(tmdbData);
                    }
                } catch (error) {
                    console.error('Failed to fetch item details', error);
                } finally {
                    setIsLoading(false);
                }
            };
            fetchData();
        } else {
            setSeriesInfo(null);
            setImdbData(null);
            setSelectedSeason(null);
        }
    }, [isOpen, item, client, type]);

    if (!item) return null;

    const episodes = seriesInfo?.episodes?.[selectedSeason || 1] || [];

    const handlePlayEpisode = (episode: any) => {
        if (!client) return;
        setActiveStream({
            url: (client as any).getSeriesStreamUrl(episode.id, episode.container_extension || 'mp4'),
            title: `${item.title} - S${episode.season}E${episode.episode_num}: ${episode.title}`,
            type: 'series'
        });
        onClose();
    };

    const handlePlayMovie = () => {
        if (!client) return;
        const extension = movieInfo?.movie_data?.container_extension || 'mp4';
        setActiveStream({
            url: (client as any).getStreamUrl(item.id, extension),
            title: item.title,
            type: 'vod'
        });
        onClose();
    };

    return (
        <AnimatePresence>
            {isOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-0 md:p-10 lg:p-16">
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={onClose}
                        className="absolute inset-0 bg-black/95 backdrop-blur-xl"
                    />

                    <motion.div
                        initial={{ opacity: 0, y: 50 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 50 }}
                        className="relative w-full max-w-7xl bg-[#0a0a0c] md:rounded-[32px] overflow-hidden shadow-[0_0_100px_rgba(0,0,0,1)] border border-white/5 flex flex-col h-full md:h-full max-h-[100vh] md:max-h-[90vh]"
                    >
                        {/* Immersive Backdrop Tier */}
                        <div className={type === 'series' ? "relative h-[150px] md:h-[220px] w-full flex-shrink-0" : "relative h-[250px] md:h-[400px] w-full flex-shrink-0"}>
                            <motion.img
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                src={imdbData?.backdrop || item.image}
                                className="w-full h-full object-cover"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-[#0a0a0c] via-transparent to-transparent" />
                            <div className="absolute inset-0 bg-gradient-to-r from-[#0a0a0c] via-transparent to-transparent" />

                            <button
                                onClick={onClose}
                                className="absolute top-8 right-8 z-[100] w-12 h-12 bg-black/40 hover:bg-white/10 rounded-full flex items-center justify-center backdrop-blur-xl border border-white/10 transition-all text-white"
                            >
                                <X size={24} />
                            </button>

                            <div className={type === 'series' ? "absolute bottom-0 left-0 w-full p-6 md:p-8 space-y-2" : "absolute bottom-0 left-0 w-full p-8 md:p-12 space-y-4"}>
                                <div className="flex flex-wrap items-center gap-3">
                                    {imdbData?.rating && (
                                        <div className="flex items-center space-x-1.5 bg-yellow-500/10 border border-yellow-500/20 px-3 py-1 rounded-lg">
                                            <Star size={14} className="text-yellow-500 fill-yellow-500" />
                                            <span className="text-sm font-bold text-yellow-500">{imdbData.rating}</span>
                                            <span className="text-[10px] text-yellow-500/50 font-black ml-1">TMDB</span>
                                        </div>
                                    )}
                                    {imdbData?.runtime && (
                                        <span className="text-xs font-bold text-zinc-400 border border-white/10 px-3 py-1 rounded-lg">
                                            {imdbData.runtime}m
                                        </span>
                                    )}
                                    <span className="text-[10px] font-black text-zinc-500 uppercase tracking-widest border border-white/10 px-3 py-1 rounded-lg">
                                        {type === 'movies' ? 'Movie' : 'Series'}
                                    </span>
                                </div>

                                <h2 className={type === 'series' ? "text-3xl md:text-4xl font-black text-white uppercase tracking-tighter leading-none" : "text-4xl md:text-6xl font-black text-white uppercase tracking-tighter leading-none"}>
                                    {item.name || item.title}
                                </h2>

                                {imdbData?.tagline && (
                                    <p className={type === 'series' ? "text-theme font-bold text-base italic opacity-80" : "text-theme font-bold text-lg italic opacity-80"}>
                                        {imdbData.tagline}
                                    </p>
                                )}

                                <div className="flex items-center space-x-4 pt-4">
                                    {type === 'movies' && (
                                        <button
                                            onClick={handlePlayMovie}
                                            className="px-10 py-4 bg-white text-black rounded-2xl font-black text-sm uppercase tracking-widest hover:bg-zinc-200 active:scale-95 transition-all flex items-center space-x-3 shadow-2xl"
                                        >
                                            <Play size={20} fill="currentColor" />
                                            <span>Watch Now</span>
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Content Tier */}
                        <div className="flex-1 flex flex-col md:flex-row min-h-0 bg-[#0a0a0c]">
                            <div className={type === 'movies' ? "w-full p-8 md:p-12 space-y-12 overflow-y-auto no-scrollbar" : "w-full md:w-[450px] p-8 md:p-12 space-y-10 overflow-y-auto no-scrollbar border-r border-white/5"}>
                                <div className={type === 'movies' ? "max-w-4xl space-y-12" : "space-y-10"}>
                                    <section className="space-y-4">
                                        <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-zinc-500">Synopsis</h4>
                                        <p className={type === 'movies' ? "text-zinc-400 text-lg leading-relaxed font-medium" : "text-zinc-400 text-base leading-relaxed font-medium"}>
                                            {imdbData?.description || item.description || "No description available for this title."}
                                        </p>
                                    </section>

                                    {imdbData?.cast && (
                                        <section className="space-y-6">
                                            <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-zinc-500">Top Cast</h4>
                                            <div className={type === 'movies' ? "grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-4" : "grid grid-cols-5 gap-3"}>
                                                {imdbData.cast.map((person: any, i: number) => (
                                                    <div key={`cast-${i}-${person.id || person.name}`} className="flex flex-col items-center space-y-2 group/cast">
                                                        <div className="w-full aspect-square rounded-xl overflow-hidden border border-white/5 transition-all">
                                                            <img
                                                                src={person.profile_path || 'https://via.placeholder.com/200?text=Cast'}
                                                                className="w-full h-full object-cover grayscale group-hover/cast:grayscale-0 transition-all duration-500"
                                                                onError={(e) => {
                                                                    (e.target as HTMLImageElement).src = 'https://via.placeholder.com/200?text=Cast';
                                                                }}
                                                            />
                                                        </div>
                                                        <span className="text-[8px] font-bold text-zinc-500 uppercase text-center leading-tight truncate w-full">{person.name}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        </section>
                                    )}

                                    <section className="grid grid-cols-2 sm:grid-cols-4 gap-8 pt-8 border-t border-white/5">
                                        <div className="space-y-2">
                                            <span className="text-[9px] font-black uppercase tracking-widest text-zinc-600">Category</span>
                                            <div className="flex flex-wrap gap-2">
                                                {(imdbData?.genres || []).slice(0, 3).map((g: string, i: number) => (
                                                    <span key={`genre-${i}`} className="text-xs font-bold text-white">{g}</span>
                                                ))}
                                            </div>
                                        </div>
                                        <div className="space-y-2">
                                            <span className="text-[9px] font-black uppercase tracking-widest text-zinc-600">Release Date</span>
                                            <span className="block text-xs font-bold text-white">{imdbData?.release_date || "Unknown"}</span>
                                        </div>
                                        {imdbData?.runtime && (
                                            <div className="space-y-2">
                                                <span className="text-[9px] font-black uppercase tracking-widest text-zinc-600">Runtime</span>
                                                <span className="block text-xs font-bold text-white">{imdbData.runtime}m</span>
                                            </div>
                                        )}
                                        <div className="space-y-2">
                                            <span className="text-[9px] font-black uppercase tracking-widest text-zinc-600">Format</span>
                                            <span className="block text-xs font-bold text-white uppercase">{type === 'movies' ? 'Feature Film' : 'Series'}</span>
                                        </div>
                                    </section>
                                </div>
                            </div>

                            {type === 'series' && (
                                <div className="flex-1 overflow-y-auto no-scrollbar p-8 md:p-12 bg-black/20">
                                    <div className="space-y-8">
                                        <div className="flex items-center justify-between">
                                            <h3 className="text-2xl font-black text-white uppercase tracking-tighter">Episodes</h3>

                                            <div className="flex bg-white/5 p-1 rounded-2xl border border-white/5">
                                                {seriesInfo?.seasons?.slice(0, 6).map((season: any) => (
                                                    <button
                                                        key={season.season_number}
                                                        onClick={() => setSelectedSeason(season.season_number)}
                                                        className={`px-5 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${selectedSeason === season.season_number ? 'bg-white text-black shadow-xl' : 'text-zinc-500 hover:text-white'}`}
                                                    >
                                                        S{season.season_number}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>

                                        <div className="grid gap-3">
                                            {isLoading ? (
                                                <div className="py-20 flex flex-col items-center justify-center space-y-4 opacity-50">
                                                    <Loader2 className="w-8 h-8 text-theme animate-spin" />
                                                    <span className="text-[10px] font-black uppercase tracking-widest">Loading Episodes</span>
                                                </div>
                                            ) : episodes.map((ep: any) => (
                                                <button
                                                    key={ep.id}
                                                    onClick={() => handlePlayEpisode(ep)}
                                                    className="group flex items-center p-5 bg-white/[0.03] hover:bg-white/[0.1] border border-white/5 rounded-2xl transition-all text-left"
                                                >
                                                    <div className="w-12 h-12 bg-black rounded-xl flex items-center justify-center border border-white/10 mr-6 shrink-0 transition-colors group-hover:bg-theme">
                                                        <Play size={16} fill="white" className="text-white ml-0.5" />
                                                    </div>
                                                    <div className="flex-1">
                                                        <span className="text-[9px] font-black text-theme uppercase tracking-widest mb-1 block">Episode {ep.episode_num}</span>
                                                        <h4 className="text-lg font-black text-white uppercase tracking-tighter line-clamp-1">{ep.title}</h4>
                                                    </div>
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    </motion.div>
                </div>
            )}
        </AnimatePresence>
    );
};

export default DetailsModal;
