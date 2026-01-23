import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAppStore } from '../store/useAppStore';
import LivePlayer from './LivePlayer';
import VODPlayer from './VODPlayer';

const PlayerModal: React.FC = () => {
    const { activeStream, setActiveStream } = useAppStore();

    if (!activeStream) return null;

    return (
        <AnimatePresence>
            {activeStream && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/95 backdrop-blur-3xl p-4 md:p-8">
                    <motion.div
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.95 }}
                        className="relative w-full h-full bg-black rounded-[40px] overflow-hidden shadow-[0_0_100px_rgba(0,0,0,0.8)] border border-white/10 group flex"
                    >
                        {/* Video Layer */}
                        <div className="relative flex-1 bg-black">
                            {activeStream.type === 'live' ? (
                                <LivePlayer
                                    url={activeStream.url}
                                    title={activeStream.title}
                                    onClose={() => setActiveStream(null)}
                                />
                            ) : (
                                <VODPlayer
                                    url={activeStream.url}
                                    title={activeStream.title}
                                    onClose={() => setActiveStream(null)}
                                />
                            )}
                        </div>

                        {/* Background Aesthetics */}
                        <div className="absolute -inset-1 bg-gradient-to-br from-[var(--theme-primary)]/10 to-transparent blur-3xl -z-10 opacity-50" />
                    </motion.div>
                </div>
            )}
        </AnimatePresence>
    );
};

export default PlayerModal;
