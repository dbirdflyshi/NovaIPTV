import React from 'react';
import { Play, Plus, Trash2 } from 'lucide-react';
import { LiveStream } from '../types/iptv';

interface ChannelCardProps {
    channel: LiveStream;
    onSelect: () => void;
    onAdd?: () => void;
    isCustom?: boolean;
    onRemove?: () => void;
    epgTitle?: string;
}

export const ChannelCard: React.FC<ChannelCardProps> = ({
    channel,
    onSelect,
    onAdd,
    isCustom,
    onRemove,
    epgTitle
}) => {
    const [imgSrc, setImgSrc] = React.useState(channel.stream_icon);
    const [isLoaded, setIsLoaded] = React.useState(false);
    const [hasError, setHasError] = React.useState(!channel.stream_icon);

    const fallbackImage = 'https://images.unsplash.com/photo-1594909122845-11baa439b7bf?q=80&w=500&auto=format&fit=crop';

    return (
        <div
            className="glass-surface p-4 rounded-2xl hover:bg-white/10 transition-all cursor-pointer group relative overflow-hidden flex flex-col items-center justify-center text-center space-y-3 min-w-[160px]"
        >
            <div onClick={onSelect} className="w-16 h-16 bg-white/5 rounded-full flex items-center justify-center overflow-hidden border border-white/10 relative">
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
            <div onClick={onSelect} className="space-y-1 w-full px-2">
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

            <div onClick={onSelect} className="absolute inset-0 bg-theme/0 group-hover:bg-theme/10 transition-colors -z-10" />
        </div>
    );
};
