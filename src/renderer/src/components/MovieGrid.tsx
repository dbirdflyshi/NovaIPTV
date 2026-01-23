import React, { useState, useEffect, useRef } from 'react';
import { MovieCard, MovieItem } from './MovieRail';
import { Loader2 } from 'lucide-react';

interface MovieGridProps {
    title: string;
    items: MovieItem[];
    onSelectItem?: (item: MovieItem) => void;
}

const MovieGrid: React.FC<MovieGridProps> = ({ title, items, onSelectItem }) => {
    const [visibleCount, setVisibleCount] = useState(24);
    const sentinelRef = useRef<HTMLDivElement>(null);

    // Reset count when items change (e.g. category change)
    useEffect(() => {
        setVisibleCount(24);
    }, [items]);

    const visibleItems = items.slice(0, visibleCount);
    const hasMore = visibleCount < items.length;

    useEffect(() => {
        if (!hasMore) return;

        const observer = new IntersectionObserver((entries) => {
            if (entries[0].isIntersecting) {
                // Throttle a bit to feel natural
                setTimeout(() => {
                    setVisibleCount(prev => Math.min(prev + 24, items.length));
                }, 100);
            }
        }, {
            rootMargin: '400px', // Start loading before reaching the very bottom
            threshold: 0.1
        });

        if (sentinelRef.current) {
            observer.observe(sentinelRef.current);
        }

        return () => observer.disconnect();
    }, [hasMore, items.length]);

    return (
        <section className="py-8 space-y-6">
            <div className="flex items-center justify-between px-8">
                <h3 className="text-2xl font-black text-white uppercase tracking-tighter">{title}</h3>
                <span className="text-xs font-bold text-zinc-600 uppercase tracking-widest">{items.length} Titles</span>
            </div>

            <div className="px-8 grid gap-8" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))' }}>
                {visibleItems.map((item, index) => (
                    <MovieCard key={`${item.id}-${index}`} item={item} onSelect={onSelectItem} />
                ))}
            </div>

            {/* Infinite Scroll Sentinel */}
            {hasMore && (
                <div ref={sentinelRef} className="flex flex-col items-center justify-center pt-8 pb-20 space-y-4">
                    <Loader2 className="w-8 h-8 text-theme animate-spin opacity-50" />
                    <p className="text-[10px] font-black uppercase tracking-[0.2em] text-zinc-600">Syncing more archives...</p>
                </div>
            )}
        </section>
    );
};

export default MovieGrid;
