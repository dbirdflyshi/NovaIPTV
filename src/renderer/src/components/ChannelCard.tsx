import React from 'react';
import { Play, Plus, Trash2, Clock } from 'lucide-react';
import { LiveStream } from '../types/iptv';

interface ChannelCardProps {
    channel: LiveStream;
    onSelect: () => void;
    onAdd?: () => void;
    isCustom?: boolean;
    onRemove?: () => void;
    epgTitle?: string;
    variant?: 'grid' | 'list';
}

export const ChannelCard: React.FC<ChannelCardProps> = ({
    channel,
    onSelect,
    onAdd,
    isCustom,
    onRemove,
    epgTitle,
    variant = 'grid'
}) => {
    const [imgSrc, setImgSrc] = React.useState(channel.stream_icon);
    const [isLoaded, setIsLoaded] = React.useState(false);
    const [hasError, setHasError] = React.useState(!channel.stream_icon);

    const fallbackImage = 'https://images.unsplash.com/photo-1594909122845-11baa439b7bf?q=80&w=500&auto=format&fit=crop';

    if (variant === 'list') {
        return (
            <div
                onClick={onSelect}
                className="group flex flex-col w-full bg-white/5 hover:bg-white/10 border border-white/5 rounded-2xl overflow-hidden transition-all cursor-pointer relative"
            >
                <div className="flex items-center h-24">
                    {/* Left Logo Section */}
                    <div className="w-24 h-full bg-black/40 flex items-center justify-center border-r border-white/5 shrink-0 group-hover:bg-black/60 transition-colors">
                        {channel.stream_icon && !hasError ? (
                            <img
                                src={imgSrc}
                                className={`w-12 h-12 object-contain transition-all duration-500 group-hover:scale-110 ${isLoaded ? 'opacity-100' : 'opacity-0'}`}
                                onLoad={() => setIsLoaded(true)}
                                onError={() => {
                                    setHasError(true);
                                    setImgSrc(fallbackImage);
                                }}
                                alt=""
                            />
                        ) : (
                            <Play size={24} className="text-zinc-700" />
                        )}
                    </div>

                    {/* Right Info Section */}
                    <div className="flex-1 min-w-0 p-6 flex flex-col justify-center">
                        <div className="flex items-baseline justify-between mb-1">
                            <h4 className="text-[10px] font-black uppercase tracking-widest text-zinc-500 group-hover:text-theme transition-colors">
                                {channel.name}
                            </h4>
                            <div className="flex items-center space-x-1.5 text-[10px] font-black text-zinc-600">
                                <Clock size={10} />
                                <span>6:00 PM</span>
                            </div>
                        </div>

                        <h3 className="text-lg font-black uppercase italic tracking-tight text-white line-clamp-1 group-hover:translate-x-1 transition-transform">
                            {epgTitle || 'No Information Available'}
                        </h3>

                        {/* Progress Bar */}
                        <div className="mt-3 w-full h-1 bg-white/5 rounded-full overflow-hidden">
                            <div className="h-full bg-theme w-1/3 shadow-[0_0_10px_rgba(var(--theme-primary-rgb),0.5)]" />
                        </div>
                    </div>

                    {/* Actions */}
                    <div className="px-6 flex items-center space-x-3 opacity-0 group-hover:opacity-100 transition-opacity">
                        {onAdd && !isCustom && (
                            <button
                                onClick={(e) => { e.stopPropagation(); onAdd(); }}
                                className="p-2.5 bg-white/5 hover:bg-theme rounded-xl transition-all border border-white/10"
                            >
                                <Plus size={16} />
                            </button>
                        )}
                        {onRemove && (
                            <button
                                onClick={(e) => { e.stopPropagation(); onRemove(); }}
                                className="p-2.5 bg-white/5 hover:bg-red-500 rounded-xl transition-all border border-white/10"
                            >
                                <Trash2 size={16} />
                            </button>
                        )}
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div
            onClick={onSelect}
            className="glass-surface p-4 rounded-2xl hover:bg-white/10 transition-all cursor-pointer group relative overflow-hidden flex flex-col items-center justify-center text-center space-y-3 min-w-[160px]"
        >
            <div className="w-16 h-16 bg-white/5 rounded-full flex items-center justify-center overflow-hidden border border-white/10 relative">
                {!isLoaded && !hasError && channel.stream_icon && (
                    <div className="absolute inset-0 bg-white/5 animate-pulse" />
                )}

                {channel.stream_icon && !hasError ? (
                    <img
                        src={imgSrc}
                        alt=""
                        className={`w-10 h-10 object-contain transition-opacity duration-300 ${isLoaded ? 'opacity-100' : 'opacity-0'}`}
                        onLoad={() => setIsLoaded(true)}
                        onError={() => {
                            setHasError(true);
                            setImgSrc(fallbackImage);
                        }}
                    />
                ) : (
                    <Play size={24} className="text-zinc-500" />
                )}
            </div>
            <div className="space-y-1 w-full px-2">
                <h4 className="text-sm font-bold leading-tight line-clamp-2">{channel.name}</h4>
                {epgTitle && (
                    <p className="text-[10px] text-theme font-black uppercase tracking-tighter line-clamp-1">
                        {epgTitle}
                    </p>
                )}
            </div>

            {/* Actions Overlay */}
            <div className="absolute top-2 right-2 flex flex-col gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                {onAdd && !isCustom && (
                    <button
                        onClick={(e) => { e.stopPropagation(); onAdd(); }}
                        className="p-1.5 bg-white/10 hover:bg-theme rounded-lg backdrop-blur-md border border-white/10"
                    >
                        <Plus size={14} />
                    </button>
                )}
                {onRemove && (
                    <button
                        onClick={(e) => { e.stopPropagation(); onRemove(); }}
                        className="p-1.5 bg-white/10 hover:bg-theme rounded-lg backdrop-blur-md border border-white/10"
                    >
                        <Trash2 size={14} />
                    </button>
                )}
            </div>

            <div className="absolute inset-0 bg-theme/0 group-hover:bg-theme/10 transition-colors -z-10" />
        </div>
    );
};
