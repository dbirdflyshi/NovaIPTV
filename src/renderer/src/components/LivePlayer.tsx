import React, { useEffect, useRef, useState } from 'react';
import { Play, Pause, SkipBack, SkipForward, Star, Volume2, VolumeX, Maximize2, X } from 'lucide-react';
import Hls from 'hls.js';
import { useAppStore } from '../store/useAppStore';
import GuideSidebar from './GuideSidebar';
import EPGChart from './EPGChart';

interface LivePlayerProps {
    url: string;
    title?: string;
    autoPlay?: boolean;
    onClose?: () => void;
}

const LivePlayer: React.FC<LivePlayerProps> = ({ url, title, autoPlay = true, onClose }) => {
    const videoRef = useRef<HTMLVideoElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const {
        activeStream,
        setActiveStream,
        allLiveStreams,
        toggleFavorite,
        favorites,
        client,
        isGuideOpen,
        toggleGuide,
        isEPGOpen,
        toggleEPG,
        setPipStream
    } = useAppStore();
    const [error, setError] = useState<string | null>(null);
    const [isRecovering, setIsRecovering] = useState(false);
    const [isPlaying, setIsPlaying] = useState(false);
    const [isMuted, setIsMuted] = useState(false);
    const [showControls, setShowControls] = useState(true);
    const controlsTimeout = useRef<NodeJS.Timeout | null>(null);

    const currentStreamId = activeStream?.streamId;
    const isFavorited = currentStreamId ? favorites.live.includes(currentStreamId) : false;

    useEffect(() => {
        const video = videoRef.current;
        if (!video) return;

        let hls: Hls | null = null;
        setError(null);
        setIsRecovering(false);

        const handleHlsError = (_event: any, data: any) => {
            const statusCode = data.response?.code || data.response?.status;
            console.error('[LivePlayer] HLS Error:', {
                type: data.type,
                details: data.details,
                fatal: data.fatal,
                url,
                status: statusCode
            });

            if (data.fatal) {
                switch (data.type) {
                    case Hls.ErrorTypes.NETWORK_ERROR:
                        if (statusCode === 403) {
                            setError('Access Denied (403). The provider might be blocking this request.');
                            hls?.destroy();
                        } else {
                            setIsRecovering(true);
                            hls?.startLoad();
                        }
                        break;
                    case Hls.ErrorTypes.MEDIA_ERROR:
                        setIsRecovering(true);
                        hls?.recoverMediaError();
                        break;
                    default:
                        setError(`Playback failed: ${data.details} (${statusCode || 'Unknown Code'})`);
                        hls?.destroy();
                        break;
                }
            }
        };

        if (url.includes('.m3u8') || !url.includes('.')) {
            if (Hls.isSupported()) {
                hls = new Hls({
                    enableWorker: false, // Windows stability: avoid worker-specific CORS issues
                    lowLatencyMode: false,
                    backBufferLength: 90,
                    maxBufferLength: 60,
                    maxMaxBufferLength: 120,
                    manifestLoadingTimeOut: 30000,
                    manifestLoadingMaxRetry: 6,
                    manifestLoadingRetryDelay: 2000,
                    fragLoadingTimeOut: 30000,
                    fragLoadingMaxRetry: 10,
                    fragLoadingRetryDelay: 3000,
                    fragLoadingMaxRetryTimeout: 64000,
                    levelLoadingTimeOut: 30000,
                    levelLoadingMaxRetry: 6,
                    levelLoadingRetryDelay: 2000,
                    xhrSetup: (xhr: XMLHttpRequest): void => {
                        xhr.withCredentials = false;
                    }
                });

                hls.on(Hls.Events.ERROR, handleHlsError);
                hls.loadSource(url);
                hls.attachMedia(video);
                hls.on(Hls.Events.MANIFEST_PARSED, () => {
                    setIsRecovering(false);
                    if (autoPlay) {
                        video.play().catch(() => setError("Interaction Required. Click play to start broadcast."));
                    }
                });
            } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
                video.src = url;
                if (autoPlay) video.play().catch(() => setError("Interaction Required. Click play to start broadcast."));
            }
        } else {
            console.log('[LivePlayer] Playing direct stream (likely .ts):', url);
            video.src = url;
            if (autoPlay) {
                video.play().catch((err) => {
                    console.error('[LivePlayer] Direct playback failed:', err);
                    setError(`Playback failed. This format (.ts) might not be supported on your system. Try switching to HLS in Settings.`);
                });
            }
        }

        return () => {
            if (hls) hls.destroy();
        };
    }, [url, autoPlay]);

    const togglePlay = () => {
        if (!videoRef.current) return;
        if (videoRef.current.paused) {
            videoRef.current.play();
            setIsPlaying(true);
        } else {
            videoRef.current.pause();
            setIsPlaying(false);
        }
    };

    const toggleMute = () => {
        if (!videoRef.current) return;
        videoRef.current.muted = !videoRef.current.muted;
        setIsMuted(videoRef.current.muted);
    };

    const handleNext = () => {
        if (!currentStreamId || !client) return;
        const index = allLiveStreams.findIndex(s => s.stream_id === currentStreamId);
        if (index !== -1 && index < allLiveStreams.length - 1) {
            const next = allLiveStreams[index + 1];
            setActiveStream({
                url: client.getLiveStreamUrl(next.stream_id),
                title: next.name,
                type: 'live',
                streamId: next.stream_id
            });
        }
    };

    const handlePrev = () => {
        if (!currentStreamId || !client) return;
        const index = allLiveStreams.findIndex(s => s.stream_id === currentStreamId);
        if (index > 0) {
            const prev = allLiveStreams[index - 1];
            setActiveStream({
                url: client.getLiveStreamUrl(prev.stream_id),
                title: prev.name,
                type: 'live',
                streamId: prev.stream_id
            });
        }
    };

    const handleMouseMove = () => {
        setShowControls(true);
        if (controlsTimeout.current) clearTimeout(controlsTimeout.current);
        controlsTimeout.current = setTimeout(() => setShowControls(false), 3000);
    };

    const toggleFullscreen = () => {
        if (!document.fullscreenElement) {
            if (containerRef.current?.requestFullscreen) {
                containerRef.current.requestFullscreen();
            } else if ((containerRef.current as any)?.webkitRequestFullscreen) {
                (containerRef.current as any).webkitRequestFullscreen();
            }
        } else {
            if (document.exitFullscreen) {
                document.exitFullscreen();
            }
        }
    };

    return (
        <div
            ref={containerRef}
            className="relative w-full h-full bg-black flex items-center justify-center overflow-hidden group"
            onMouseMove={handleMouseMove}
            onMouseLeave={() => setShowControls(false)}
            style={{ cursor: showControls ? 'default' : 'none' }}
        >
            <video
                ref={videoRef}
                className="w-full h-full object-contain"
                playsInline
                onPlay={() => { setIsPlaying(true); setError(null); }}
                onPause={() => setIsPlaying(false)}
                onClick={togglePlay}
            />

            {/* Custom UI Overlay */}
            <div
                className={`absolute inset-0 z-20 bg-gradient-to-t from-black/80 via-transparent to-black/60 transition-opacity duration-500 flex flex-col ${showControls || !isPlaying ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}
            >

                {/* Top Bar */}
                <div className="p-8 flex items-center justify-between">
                    <div className="flex flex-col">
                        <h3 className="text-2xl font-black text-white uppercase tracking-tighter italic drop-shadow-2xl">
                            {title || 'Live Broadcast'}
                        </h3>
                    </div>

                    <button
                        onClick={(e) => {
                            e.stopPropagation();
                            if (activeStream) {
                                setPipStream(activeStream);
                                setActiveStream(null);
                            }
                            onClose?.();
                        }}
                        className="p-3 rounded-full bg-white/5 hover:bg-theme text-white transition-all backdrop-blur-xl border border-white/10 hover:scale-110 active:scale-95 z-30"
                        title="Minimize to PiP"
                    >
                        <X size={24} />
                    </button>
                </div>

                {/* Bottom Bar */}
                <div className="mt-auto p-12 flex flex-col pointer-events-none">
                    <div className="grid grid-cols-3 items-center pointer-events-auto">
                        {/* Left: Volume & Favorite */}
                        <div className="flex items-center space-x-8">
                            <button
                                onClick={(e) => {
                                    e.stopPropagation();
                                    toggleMute();
                                }}
                                className="text-white/70 hover:text-white transition-colors"
                            >
                                {isMuted ? <VolumeX size={24} /> : <Volume2 size={24} />}
                            </button>

                            {currentStreamId && (
                                <button
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        toggleFavorite('live', currentStreamId);
                                    }}
                                    className={`transition-colors ${isFavorited ? 'text-yellow-500' : 'text-white/70 hover:text-white'}`}
                                >
                                    <Star size={24} fill={isFavorited ? "currentColor" : "none"} />
                                </button>
                            )}
                        </div>

                        {/* Middle: Playback Controls */}
                        <div className="flex items-center justify-center space-x-12">
                            <button
                                onClick={(e) => {
                                    e.stopPropagation();
                                    handlePrev();
                                }}
                                className="p-2 text-white/50 hover:text-white transition-all transform hover:scale-110 active:scale-95"
                            >
                                <SkipBack size={32} />
                            </button>

                            <button
                                onClick={(e) => {
                                    e.stopPropagation();
                                    togglePlay();
                                }}
                                className="w-20 h-20 flex items-center justify-center rounded-full bg-theme text-white shadow-[0_0_50px_rgba(var(--theme-primary-rgb),0.5)] transform hover:scale-110 active:scale-95 transition-all"
                            >
                                {isPlaying ? <Pause size={40} fill="currentColor" /> : <Play size={40} fill="currentColor" className="ml-1" />}
                            </button>

                            <button
                                onClick={(e) => {
                                    e.stopPropagation();
                                    handleNext();
                                }}
                                className="p-2 text-white/50 hover:text-white transition-all transform hover:scale-110 active:scale-95"
                            >
                                <SkipForward size={32} />
                            </button>
                        </div>

                        {/* Right: Fullscreen & Guide & EPG */}
                        <div className="flex justify-end items-center space-x-6">
                            <button
                                onClick={(e) => {
                                    e.stopPropagation();
                                    toggleEPG();
                                }}
                                className={`text-[10px] font-black uppercase tracking-widest px-4 py-2 rounded-full border transition-all ${isEPGOpen ? 'bg-theme text-white border-theme shadow-lg shadow-theme/20' : 'text-white/50 border-white/10 hover:text-white hover:border-white/20'}`}
                            >
                                Schedule
                            </button>

                            <button
                                onClick={(e) => {
                                    e.stopPropagation();
                                    toggleFullscreen();
                                }}
                                className="text-white/70 hover:text-white transition-colors transform hover:scale-110 active:scale-95"
                            >
                                <Maximize2 size={24} />
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            {error && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/80 backdrop-blur-md p-8 text-center space-y-4 z-50">
                    <div className="w-16 h-16 bg-theme/20 rounded-full flex items-center justify-center border border-theme/30">
                        <Play size={32} className="text-theme" />
                    </div>
                    <div className="space-y-1">
                        <h4 className="text-white font-black uppercase tracking-widest text-sm">Signal Lost</h4>
                        <p className="text-zinc-500 text-xs font-medium max-w-xs">{error}</p>
                    </div>
                    <button
                        onClick={() => window.location.reload()}
                        className="px-8 py-3 bg-white text-black hover:bg-zinc-200 rounded-full text-xs font-black uppercase tracking-widest transition-all active:scale-95 flex items-center gap-2 shadow-2xl"
                    >
                        <Play size={16} fill="currentColor" />
                        Retry Connection
                    </button>
                </div>
            )}

            {isRecovering && !error && (
                <div className="absolute bottom-10 right-10 flex items-center space-x-3 bg-black/60 backdrop-blur-xl px-4 py-2 rounded-full border border-white/10">
                    <div className="w-2 h-2 bg-theme rounded-full animate-pulse shadow-theme" />
                    <span className="text-[10px] font-black text-white uppercase tracking-widest">Recovering Stream...</span>
                </div>
            )}

            <GuideSidebar isOpen={isGuideOpen} onClose={toggleGuide} />
            <EPGChart />
        </div>
    );
};

export default LivePlayer;
