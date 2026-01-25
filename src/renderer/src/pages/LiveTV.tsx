import React, { useState, useEffect, useMemo } from 'react';
import { useAppStore } from '../store/useAppStore';
import { filterByLatin } from '../utils/stringUtils';
import { Category, LiveStream } from '../types/iptv';
import { Play, Plus, Trash2, FolderPlus, ChevronRight, Grid, List, Loader2, X } from 'lucide-react';
import { ChannelCard } from '../components/ChannelCard';

const LiveTV: React.FC = () => {
    const {
        client,
        searchQuery,
        setActiveStream,
        customCategories,
        createCustomCategory,
        addToCustomCategory,
        deleteCustomCategory,
        removeFromCustomCategory,
        allLiveStreams,
        latinOnly
    } = useAppStore();

    const [categories, setCategories] = useState<Category[]>([]);
    const [channels, setChannels] = useState<LiveStream[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isCategoryLoading, setIsCategoryLoading] = useState(false);
    const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
    const [categorySearchQuery, setCategorySearchQuery] = useState('');
    const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
    const [isCreatingCategory, setIsCreatingCategory] = useState(false);
    const [newCategoryName, setNewCategoryName] = useState('');
    const [epgData, setEpgData] = useState<Record<number, any>>({});
    const [showAssignModal, setShowAssignModal] = useState<LiveStream | null>(null);

    const allCategoriesList = useMemo(() => {
        const customs = Object.entries(customCategories).map(([id, cat]) => ({
            category_id: id,
            category_name: `⭐ ${cat.name}`,
            isCustom: true
        }));
        return [...customs, ...categories];
    }, [categories, customCategories]);

    const filteredCategories = useMemo(() => {
        const filtered = allCategoriesList.filter(cat =>
            cat.category_name.toLowerCase().includes(categorySearchQuery.toLowerCase())
        );
        return filterByLatin(filtered, latinOnly);
    }, [allCategoriesList, categorySearchQuery, latinOnly]);

    const filteredChannels = useMemo(() => {
        if (searchQuery.trim() !== '') {
            // Global Search: Search across ALL streams
            const query = searchQuery.toLowerCase();
            const filtered = allLiveStreams.filter(chan =>
                chan.name.toLowerCase().includes(query) ||
                chan.num?.toString().includes(query)
            );
            return filterByLatin(filtered, latinOnly);
        }

        // Category Search: Search only within selected category
        let base = channels;
        if (selectedCategory?.startsWith('custom_')) {
            const custom = customCategories[selectedCategory];
            if (custom) {
                base = allLiveStreams.filter(s => custom.streamIds.includes(s.stream_id));
            }
        }

        return filterByLatin(base, latinOnly);
    }, [channels, searchQuery, selectedCategory, customCategories, allLiveStreams, latinOnly]);

    const handleChannelSelect = (channel: LiveStream) => {
        if (!client) return;
        const url = client.getLiveStreamUrl(channel.stream_id);
        setActiveStream({
            url,
            title: channel.name,
            type: 'live',
            streamId: channel.stream_id
        });
    };

    const handleCreateCategory = (e: React.FormEvent) => {
        e.preventDefault();
        if (newCategoryName.trim()) {
            createCustomCategory(newCategoryName.trim());
            setNewCategoryName('');
            setIsCreatingCategory(false);
        }
    };

    useEffect(() => {
        const fetchData = async () => {
            if (!client) return;
            setIsLoading(true);
            try {
                const cats = await client.getLiveCategories();
                setCategories(cats);
                if (cats.length > 0 && !selectedCategory) {
                    const firstCat = String(cats[0].category_id);
                    setSelectedCategory(firstCat);
                }
            } catch (error) {
                console.error('Failed to fetch live data', error);
            } finally {
                setIsLoading(false);
            }
        };
        fetchData();
    }, [client]);

    useEffect(() => {
        const fetchChannels = async () => {
            if (!client || !selectedCategory || selectedCategory.startsWith('custom_')) {
                setChannels([]);
                return;
            }
            setIsCategoryLoading(true);
            try {
                const streams = await client.getLiveStreams(selectedCategory);
                setChannels(streams);

                if (viewMode === 'list' && streams.length > 0) {
                    const prefetchEPG = async () => {
                        const topStreams = streams.slice(0, 10);

                        for (const chan of topStreams) {
                            try {
                                const epg = await client.getShortEPG(chan.stream_id);
                                if (epg?.epg_listings?.[0]) {
                                    setEpgData(prev => ({ ...prev, [chan.stream_id]: epg.epg_listings[0] }));
                                }
                                await new Promise(r => setTimeout(r, 400));
                            } catch (e) {
                            }
                        }
                    };
                    prefetchEPG();
                }
            } catch (error) {
                console.error('Failed to fetch streams', error);
            } finally {
                setIsCategoryLoading(false);
            }
        };
        fetchChannels();
    }, [client, selectedCategory, viewMode]);

    return (
        <div className="flex h-full overflow-hidden">
            {/* Category List (Sub-sidebar) */}
            <div className="w-72 bg-black/20 border-r border-white/5 flex flex-col h-full">
                <div className="p-6 border-b border-white/5 space-y-4">
                    <div className="flex items-center justify-between">
                        <h3 className="text-xs font-black text-zinc-500 uppercase tracking-widest">Categories</h3>
                        <button
                            onClick={() => setIsCreatingCategory(!isCreatingCategory)}
                            className="p-1.5 bg-white/5 text-zinc-400 hover:text-theme transition-colors rounded-lg border border-white/5"
                        >
                            <FolderPlus size={14} />
                        </button>
                    </div>

                    {isCreatingCategory && (
                        <form onSubmit={handleCreateCategory} className="space-y-2">
                            <input
                                autoFocus
                                type="text"
                                placeholder="Category Name..."
                                className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-theme transition-all font-bold"
                                value={newCategoryName}
                                onChange={(e) => setNewCategoryName(e.target.value)}
                            />
                            <div className="flex gap-2">
                                <button type="submit" className="flex-1 py-1.5 bg-theme rounded-lg text-[10px] font-black uppercase tracking-widest">Create</button>
                                <button type="button" onClick={() => setIsCreatingCategory(false)} className="px-3 py-1.5 bg-white/5 rounded-lg text-[10px] font-black uppercase tracking-widest">X</button>
                            </div>
                        </form>
                    )}

                    <div className="relative">
                        <input
                            type="text"
                            placeholder="Search categories..."
                            className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-theme transition-all lowercase"
                            value={categorySearchQuery}
                            onChange={(e) => setCategorySearchQuery(e.target.value)}
                        />
                    </div>
                </div>

                <div className="flex-1 overflow-y-auto custom-scrollbar p-4">
                    <div className="space-y-1">
                        {filteredCategories.map(cat => (
                            <div key={cat.category_id} className="group flex items-center">
                                <button
                                    onClick={() => setSelectedCategory(String(cat.category_id))}
                                    className={`flex-1 flex items-center justify-between px-4 py-3 rounded-xl transition-all ${selectedCategory === String(cat.category_id) ? 'bg-white/10 text-white' : 'text-zinc-400 hover:text-white hover:bg-white/5'
                                        }`}
                                >
                                    <span className="text-sm font-bold truncate">{cat.category_name}</span>
                                    {selectedCategory === String(cat.category_id) ? <ChevronRight size={16} /> : null}
                                </button>
                                {('isCustom' in cat && (cat as any).isCustom) && (
                                    <button
                                        onClick={() => deleteCustomCategory(String(cat.category_id))}
                                        className="p-2 opacity-0 group-hover:opacity-100 text-zinc-600 hover:text-theme transition-all"
                                    >
                                        <Trash2 size={14} />
                                    </button>
                                )}
                            </div>
                        ))}
                    </div>
                </div>
            </div>

            {/* Channel Grid Section */}
            <div className="flex-1 overflow-y-auto custom-scrollbar p-8">
                {/* Header Section */}
                <div className="flex items-center justify-between mb-8">
                    <div>
                        <h1 className="text-3xl font-black italic uppercase tracking-tighter">
                            {searchQuery ? 'Global Search Results' : 'Live Guide'}
                        </h1>
                        <p className="text-zinc-500 font-medium">
                            {searchQuery
                                ? `Found ${filteredChannels.length} channels matching "${searchQuery}"`
                                : `Browse Channels in ${allCategoriesList.find(c => String(c.category_id) === selectedCategory)?.category_name || 'Category'}`
                            }
                        </p>
                    </div>

                    <div className="flex items-center space-x-6">
                        {/* View Mode Toggles */}
                        <div className="flex items-center space-x-2 bg-white/5 p-1 rounded-xl">
                            <button
                                onClick={() => setViewMode('grid')}
                                className={`p-2 rounded-lg transition-all ${viewMode === 'grid' ? 'bg-white/10 text-white shadow-xl' : 'text-zinc-500 hover:text-white'}`}
                            >
                                <Grid size={20} />
                            </button>
                            <button
                                onClick={() => setViewMode('list')}
                                className={`p-2 rounded-lg transition-all ${viewMode === 'list' ? 'bg-white/10 text-white shadow-xl' : 'text-zinc-500 hover:text-white'}`}
                            >
                                <List size={20} />
                            </button>
                        </div>
                    </div>
                </div>

                {/* Content Area */}
                {isLoading && !selectedCategory?.startsWith('custom_') ? (
                    <div className="flex flex-col items-center justify-center h-64 space-y-4">
                        <Loader2 className="w-12 h-12 text-theme animate-spin" />
                        <p className="text-zinc-500 font-bold uppercase tracking-widest text-xs">Syncing Satellite Feed...</p>
                    </div>
                ) : isCategoryLoading ? (
                    <div className="flex flex-col items-center justify-center h-64 space-y-4 animate-in fade-in duration-300">
                        <div className="relative">
                            <Loader2 className="w-10 h-10 text-theme animate-spin" />
                            <div className="absolute inset-0 bg-theme/20 blur-xl rounded-full animate-pulse" />
                        </div>
                        <p className="text-zinc-500 font-bold uppercase tracking-[0.2em] text-[10px]">Tuning frequency...</p>
                    </div>
                ) : filteredChannels.length > 0 ? (
                    <div className={viewMode === 'grid' ? "grid gap-4" : "space-y-2"} style={viewMode === 'grid' ? { gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))' } : {}}>
                        {filteredChannels.map((chan) => (
                            <ChannelCard
                                key={chan.stream_id}
                                channel={chan}
                                variant={viewMode === 'list' ? 'list' : 'grid'}
                                epgTitle={epgData[chan.stream_id]?.title}
                                isCustom={selectedCategory?.startsWith('custom_') && !searchQuery}
                                onSelect={() => handleChannelSelect(chan)}
                                onAdd={() => setShowAssignModal(chan)}
                                onRemove={selectedCategory?.startsWith('custom_') ? () => removeFromCustomCategory(selectedCategory!, chan.stream_id) : undefined}
                            />
                        ))}
                    </div>
                ) : (
                    <div className="flex flex-col items-center justify-center h-64 text-center space-y-4 opacity-30 italic">
                        <Play size={48} className="text-zinc-800" />
                        <h3 className="text-white font-black uppercase tracking-widest text-sm">No Signal Detected</h3>
                        <p className="text-zinc-500 text-xs">Try a different frequency or search term</p>
                    </div>
                )}
            </div>

            {/* Assignment Modal */}
            {showAssignModal && (
                <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
                    <div className="bg-[#1a1a1e] border border-white/10 p-8 rounded-[32px] w-full max-w-md shadow-2xl space-y-6">
                        <div className="flex items-center justify-between">
                            <h3 className="text-xl font-black italic uppercase tracking-tighter">Assign to Category</h3>
                            <button onClick={() => setShowAssignModal(null)} className="text-zinc-500 hover:text-white transition-colors">
                                <X size={20} />
                            </button>
                        </div>
                        <p className="text-xs font-bold text-zinc-500 uppercase tracking-widest">Select category for <span className="text-white italic">"{showAssignModal.name}"</span></p>

                        <div className="space-y-2 max-h-60 overflow-y-auto custom-scrollbar pr-2">
                            {Object.entries(customCategories).length > 0 ? (
                                Object.entries(customCategories).map(([id, cat]) => (
                                    <button
                                        key={id}
                                        onClick={() => {
                                            addToCustomCategory(id, showAssignModal.stream_id);
                                            setShowAssignModal(null);
                                        }}
                                        className="w-full flex items-center justify-between px-4 py-3 bg-white/5 hover:bg-white/10 rounded-xl transition-all group"
                                    >
                                        <span className="font-bold text-sm tracking-tight">{cat.name}</span>
                                        <Plus size={16} className="text-theme opacity-0 group-hover:opacity-100 transition-opacity" />
                                    </button>
                                ))
                            ) : (
                                <p className="text-center py-8 text-zinc-600 text-xs italic">No custom categories created yet.</p>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default LiveTV;
