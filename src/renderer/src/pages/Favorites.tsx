import React, { useMemo } from 'react';
import MovieRail from '../components/MovieRail';
import { useAppStore } from '../store/useAppStore';
import { Star } from 'lucide-react';

const Favorites: React.FC = () => {
    const { favorites, allLiveStreams, allVodStreams, allSeriesStreams, setActiveStream, setDetailsItem, client } = useAppStore();

    const favoriteLive = useMemo(() => {
        return allLiveStreams.filter(s => favorites.live.includes(s.stream_id));
    }, [favorites.live, allLiveStreams]);

    const favoriteMovies = useMemo(() => {
        return allVodStreams.filter(s => favorites.movies.includes(s.stream_id));
    }, [favorites.movies, allVodStreams]);

    const favoriteSeries = useMemo(() => {
        return allSeriesStreams.filter(s => favorites.series.includes(s.series_id));
    }, [favorites.series, allSeriesStreams]);

    const handleItemSelect = (item: any, type: 'live' | 'movies' | 'series') => {
        if (type === 'live') {
            if (!client) return;
            setActiveStream({
                url: client.getLiveStreamUrl(item.stream_id),
                title: item.name,
                type: 'live'
            });
        } else {
            setDetailsItem(item, type === 'series' ? 'series' : 'movies');
        }
    };

    const hasFavorites = favoriteLive.length > 0 || favoriteMovies.length > 0 || favoriteSeries.length > 0;

    return (
        <div className="pt-8 px-8">
            <h1 className="text-4xl font-black italic tracking-tighter text-white uppercase mb-8">Favorites</h1>

            {!hasFavorites ? (
                <div className="flex flex-col items-center justify-center py-20 text-center space-y-4 opacity-50">
                    <div className="w-20 h-20 bg-white/5 rounded-full flex items-center justify-center border border-white/10">
                        <Star size={32} className="text-zinc-600" />
                    </div>
                    <h3 className="text-xl font-bold uppercase tracking-widest">Your collection is empty</h3>
                    <p className="text-zinc-500 max-w-xs">Mark items as favorite to see them here for quick access.</p>
                </div>
            ) : (
                <div className="space-y-12">
                    {favoriteLive.length > 0 && (
                        <MovieRail
                            title="Favorite Channels"
                            items={favoriteLive.map(item => ({
                                id: item.stream_id,
                                title: item.name,
                                image: item.stream_icon || '',
                                rating: 'LIVE'
                            }))}
                            onSelectItem={(item) => handleItemSelect(favoriteLive.find(s => s.stream_id === item.id), 'live')}
                        />
                    )}

                    {favoriteMovies.length > 0 && (
                        <MovieRail
                            title="Favorite Movies"
                            items={favoriteMovies.map(item => ({
                                id: item.stream_id,
                                title: item.name,
                                image: item.stream_icon || '',
                                rating: item.rating,
                                year: item.added
                            }))}
                            onSelectItem={(item) => handleItemSelect(favoriteMovies.find(s => s.stream_id === item.id), 'movies')}
                        />
                    )}

                    {favoriteSeries.length > 0 && (
                        <MovieRail
                            title="Favorite Series"
                            items={favoriteSeries.map(item => ({
                                id: item.series_id,
                                title: item.name,
                                image: item.cover || '',
                                rating: item.rating,
                                year: item.last_modified
                            }))}
                            onSelectItem={(item) => handleItemSelect(favoriteSeries.find(s => s.series_id === item.id), 'series')}
                        />
                    )}
                </div>
            )}
        </div>
    );
};

export default Favorites;
