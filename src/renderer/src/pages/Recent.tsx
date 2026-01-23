import React from 'react';
import MovieRail from '../components/MovieRail';
import { useAppStore } from '../store/useAppStore';
import { Play } from 'lucide-react';
import { LiveStream, Movie, Series } from '../types/iptv';

const Recent: React.FC = () => {
    const { recentlyWatched, setActiveStream, setDetailsItem, client } = useAppStore();

    const handleItemSelect = (item: any) => {
        if ('stream_type' in item && item.stream_type === 'live') {
            if (!client) return;
            setActiveStream({
                url: client.getLiveStreamUrl(item.stream_id),
                title: item.name,
                type: 'live'
            });
        } else if ('series_id' in item) {
            setDetailsItem(item, 'series');
        } else {
            setDetailsItem(item, 'movies');
        }
    };

    const liveItems = recentlyWatched.filter(item => 'stream_type' in item && item.stream_type === 'live') as LiveStream[];
    const movieItems = recentlyWatched.filter(item => 'stream_id' in item && !('stream_type' in item)) as Movie[];
    const seriesItems = recentlyWatched.filter(item => 'series_id' in item) as Series[];

    return (
        <div className="pt-8 px-8">
            <h1 className="text-4xl font-black italic tracking-tighter text-white uppercase mb-8">Recently Watched</h1>

            <div className="space-y-12">
                {recentlyWatched.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-20 text-center space-y-4 opacity-50">
                        <div className="w-20 h-20 bg-white/5 rounded-full flex items-center justify-center border border-white/10">
                            <Play size={32} className="text-zinc-600" />
                        </div>
                        <h3 className="text-xl font-bold uppercase tracking-widest">Nothing recorded yet</h3>
                        <p className="text-zinc-500 max-w-xs">Start watching some content and it will appear here for quick access.</p>
                    </div>
                ) : (
                    <>
                        {liveItems.length > 0 && (
                            <MovieRail
                                title="Recent Channels"
                                items={liveItems.map(item => ({
                                    id: item.stream_id,
                                    title: item.name,
                                    image: item.stream_icon || '',
                                    rating: 'LIVE'
                                }))}
                                onSelectItem={handleItemSelect}
                            />
                        )}

                        {movieItems.length > 0 && (
                            <MovieRail
                                title="Recent Movies"
                                items={movieItems.map(item => ({
                                    id: item.stream_id,
                                    title: item.name,
                                    image: item.stream_icon || '',
                                    rating: item.rating,
                                    year: item.added
                                }))}
                                onSelectItem={handleItemSelect}
                            />
                        )}

                        {seriesItems.length > 0 && (
                            <MovieRail
                                title="Recent Series"
                                items={seriesItems.map(item => ({
                                    id: item.series_id,
                                    title: item.name,
                                    image: item.cover || '',
                                    rating: item.rating,
                                    year: item.last_modified
                                }))}
                                onSelectItem={handleItemSelect}
                            />
                        )}
                    </>
                )}
            </div>
        </div>
    );
};

export default Recent;
