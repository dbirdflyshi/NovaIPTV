import React, { useState, useMemo, useEffect } from 'react';
import MovieRail from '../components/MovieRail';
import MovieGrid from '../components/MovieGrid';
import { useAppStore } from '../store/useAppStore';
import { filterByLatin } from '../utils/stringUtils';
import { Filter, Loader2 } from 'lucide-react';
import { Category, Series } from '../types/iptv';



const SeriesPage: React.FC = () => {
    const { client, recentlyWatched, searchQuery, setDetailsItem, latinOnly } = useAppStore();
    const [categories, setCategories] = useState<Category[]>([]);
    const [series, setSeries] = useState<Series[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isCategoryLoading, setIsCategoryLoading] = useState(false);
    const [selectedCategory, setSelectedCategory] = useState<string | null>(null);

    const filteredCategoriesList = useMemo(() => {
        return filterByLatin(categories, latinOnly);
    }, [categories, latinOnly]);


    const handleSeriesSelect = (item: any) => {
        setDetailsItem(item, 'series');
    };

    useEffect(() => {
        const fetchCategories = async () => {
            if (!client) return;
            setIsLoading(true);
            try {
                const cats = await client.getSeriesCategories();
                setCategories(cats);
                if (cats.length > 0 && !selectedCategory) {
                    const firstCat = cats[0].category_id;
                    setSelectedCategory(firstCat);
                }
            } catch (error) {
                console.error('Failed to fetch series categories', error);
            } finally {
                setIsLoading(false);
            }
        };
        fetchCategories();
    }, [client]);

    useEffect(() => {
        const fetchSeries = async () => {
            if (!client || !selectedCategory) return;
            setIsCategoryLoading(true);
            try {
                const streams = await client.getSeries(selectedCategory);
                setSeries(streams);
            } catch (error) {
                console.error('Failed to fetch series', error);
            } finally {
                setIsCategoryLoading(false);
            }
        };
        fetchSeries();
    }, [client, selectedCategory]);

    const filteredSeries = useMemo(() => {
        const filtered = series.filter(s => {
            const matchesSearch = s.name.toLowerCase().includes(searchQuery.toLowerCase());
            return matchesSearch;
        });
        return filterByLatin(filtered, latinOnly);
    }, [series, searchQuery, latinOnly]);

    return (
        <div className="pb-20 pt-8">
            <div className="px-8 flex flex-col md:flex-row md:items-center justify-end gap-4">
                <div className="flex items-center space-x-4">
                    <div className="flex items-center space-x-2 bg-white/5 border border-white/10 rounded-xl px-4 py-3">
                        <Filter size={18} className="text-zinc-500" />
                        <select
                            className="bg-transparent border-none focus:ring-0 text-sm font-semibold outline-none cursor-pointer text-white"
                            value={selectedCategory || ''}
                            onChange={(e) => setSelectedCategory(e.target.value)}
                        >
                            {filteredCategoriesList.map(cat => (
                                <option key={cat.category_id} value={cat.category_id} className="bg-bg-secondary text-white">{cat.category_name}</option>
                            ))}
                        </select>
                    </div>
                </div>
            </div>

            {isLoading ? (
                <div className="flex flex-col items-center justify-center py-20">
                    <Loader2 className="w-12 h-12 text-theme animate-spin mb-4" />
                    <p className="text-zinc-500 font-medium italic uppercase tracking-widest text-xs">Syncing series catalog...</p>
                </div>
            ) : isCategoryLoading ? (
                <div className="flex flex-col items-center justify-center py-20 animate-in fade-in duration-300">
                    <Loader2 className="w-10 h-10 text-theme animate-spin mb-4" />
                    <p className="text-zinc-500 font-bold uppercase tracking-[0.2em] text-[10px]">Retrieving seasonal data...</p>
                </div>
            ) : (
                <>
                    {recentlyWatched.length > 0 && (
                        <MovieRail
                            title="Continue Watching"
                            items={recentlyWatched.map(m => ({
                                id: (m as any).stream_id || (m as any).series_id,
                                title: (m as any).name,
                                image: (m as any).stream_icon || (m as any).cover,
                                rating: (m as any).rating,
                                year: (m as any).added
                            }))}
                            onSelectItem={handleSeriesSelect}
                        />
                    )}

                    <MovieGrid
                        title="Available Series"
                        items={filteredSeries.map(s => ({
                            id: s.series_id,
                            title: s.name,
                            image: s.cover,
                            rating: s.rating,
                            year: s.last_modified
                        }))}
                        onSelectItem={handleSeriesSelect}
                    />
                </>
            )}


        </div>
    );
};

export default SeriesPage;
