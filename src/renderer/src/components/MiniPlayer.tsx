import React, { useEffect, useRef, useState } from 'react';
import { motion, useDragControls } from 'framer-motion';
import { Play, Pause, Volume2, VolumeX, Maximize2, X } from 'lucide-react';
import Hls from 'hls.js';
import { useAppStore } from '../store/useAppStore';

const MiniPlayer: React.FC = () => {
    const { pipStream, setPipStream, setActiveStream } = useAppStore();
    const videoRef = useRef<HTMLVideoElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const [isPlaying, setIsPlaying] = useState(true);
    const [isMuted, setIsMuted] = useState(false);
    const [isHovered, setIsHovered] = useState(false);
    const [width, setWidth] = useState(320);
    const [isResizing, setIsResizing] = useState(false);
    const dragControls = useDragControls();

    useEffect(() => {
        const handleMouseMove = (e: MouseEvent) => {
            if (!isResizing || !containerRef.current) return;

            const rect = containerRef.current.getBoundingClientRect();
            // We resize from the top-left corner relative to the mouse 
            // but the window is fixed bottom-right.
            // A simpler way: use the mouse delta.
            const newWidth = Math.max(200, Math.min(800, rect.right - e.clientX));
            setWidth(newWidth);
        };

        const handleMouseUp = () => {
            setIsResizing(false);
            document.body.style.cursor = 'default';
        };

        if (isResizing) {
            window.addEventListener('mousemove', handleMouseMove);
            window.addEventListener('mouseup', handleMouseUp);
            document.body.style.cursor = 'nwse-resize';
        }

        return () => {
            window.removeEventListener('mousemove', handleMouseMove);
            window.removeEventListener('mouseup', handleMouseUp);
        };
    }, [isResizing]);

    useEffect(() => {
        const video = videoRef.current;
        if (!video || !pipStream) return;

        let hls: Hls | null = null;
        const url = pipStream.url;

        if (url.includes('.m3u8') || !url.includes('.')) {
            if (Hls.isSupported()) {
                hls = new Hls({
                    enableWorker: true,
                    lowLatencyMode: false,
                });
                hls.loadSource(url);
                hls.attachMedia(video);
                hls.on(Hls.Events.MANIFEST_PARSED, () => {
                    video.play().catch(console.error);
                });
            } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
                video.src = url;
                video.play().catch(console.error);
            }
        } else {
            video.src = url;
            video.play().catch(console.error);
        }

        return () => {
            if (hls) hls.destroy();
        };
    }, [pipStream]);

    if (!pipStream) return null;

    const togglePlay = (e: React.MouseEvent) => {
        e.stopPropagation();
        if (!videoRef.current) return;
        if (videoRef.current.paused) {
            videoRef.current.play();
            setIsPlaying(true);
        } else {
            videoRef.current.pause();
            setIsPlaying(false);
        }
    };

    const toggleMute = (e: React.MouseEvent) => {
        e.stopPropagation();
        if (!videoRef.current) return;
        videoRef.current.muted = !videoRef.current.muted;
        setIsMuted(videoRef.current.muted);
    };

    const restoreToMain = (e: React.MouseEvent) => {
        e.stopPropagation();
        setActiveStream(pipStream);
        setPipStream(null);
    };

    const closePip = (e: React.MouseEvent) => {
        e.stopPropagation();
        setPipStream(null);
    };

    const startResizing = (e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setIsResizing(true);
    };

    return (
        <motion.div
            ref={containerRef}
            drag={!isResizing}
            dragControls={dragControls}
            dragMomentum={false}
            initial={{ opacity: 0, scale: 0.8, x: 20, y: 20 }}
            animate={{ opacity: 1, scale: 1, x: 0, y: 0 }}
            exit={{ opacity: 0, scale: 0.8 }}
            style={{ width: `${width}px`, height: `${width * (9 / 16)}px` }}
            className="fixed bottom-8 right-8 bg-black rounded-2xl shadow-2xl border border-white/10 overflow-hidden z-[9999] group shadow-[0_20px_50px_rgba(0,0,0,0.5)]"
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => setIsHovered(false)}
        >
            <video
                ref={videoRef}
                className="w-full h-full object-cover"
                playsInline
                autoPlay
                muted={isMuted}
                onClick={togglePlay}
            />

            {/* Overlay Controls */}
            <div className={`absolute inset-0 bg-black/40 flex flex-col transition-opacity duration-300 ${isHovered || isResizing ? 'opacity-100' : 'opacity-0'}`}>
                {/* Header Actions */}
                <div className="p-3 flex justify-between items-start">
                    <div className="flex items-center space-x-2">
                        <button
                            onClick={closePip}
                            className="p-1.5 bg-black/50 hover:bg-red-500 rounded-full text-white transition-colors"
                        >
                            <X size={14} />
                        </button>
                    </div>
                    <button
                        onClick={restoreToMain}
                        className="p-1.5 bg-black/50 hover:bg-theme rounded-full text-white transition-colors"
                        title="Return to Main Player"
                    >
                        <Maximize2 size={14} />
                    </button>
                </div>

                {/* Center Play/Pause */}
                <div className="flex-1 flex items-center justify-center">
                    <button
                        onClick={togglePlay}
                        className="w-12 h-12 flex items-center justify-center rounded-full bg-theme/80 backdrop-blur-md text-white border border-white/20 transform hover:scale-110 active:scale-95 transition-all"
                    >
                        {isPlaying ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" className="ml-1" />}
                    </button>
                </div>

                {/* Bottom Bar */}
                <div className="p-3 bg-gradient-to-t from-black/80 to-transparent">
                    <div className="flex items-center justify-between">
                        <span className="text-[10px] font-black uppercase tracking-widest text-white truncate max-w-[70%]">
                            {pipStream.title}
                        </span>
                        <button
                            onClick={toggleMute}
                            className="text-white/70 hover:text-white"
                        >
                            {isMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
                        </button>
                    </div>
                </div>
            </div>

            {/* Resize Handle (Top-Left corner of the window, since window is bottom-right) */}
            <div
                className="absolute top-0 left-0 w-6 h-6 cursor-nwse-resize z-[100] group/resize"
                onMouseDown={startResizing}
            >
                <div className="absolute top-1 left-1 w-2 h-2 border-t-2 border-l-2 border-white/20 group-hover/resize:border-theme transition-colors rounded-tl-sm" />
            </div>

            {/* Drag Handle (Top edge) */}
            <div className="absolute top-0 left-6 right-0 h-6 cursor-move z-[90]" onPointerDown={(e) => dragControls.start(e)} />
        </motion.div>
    );
};

export default MiniPlayer;
