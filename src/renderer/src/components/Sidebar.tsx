import React from 'react';
import { NavLink } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
    Tv,
    Film,
    Layers as SeriesIcon,
    Trophy,
    Heart,
    History,
    Settings as SettingsIcon,
    ChevronLeft,
    ChevronRight
} from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { useAppStore } from '../store/useAppStore';

function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs));
}

const Sidebar: React.FC = () => {
    const { isSidebarExpanded, toggleSidebar, setSearchQuery } = useAppStore();


    const navItems = [
        { name: 'Live TV', icon: Tv, path: '/live' },
        { name: 'Movies', icon: Film, path: '/movies' },
        { name: 'Series', icon: SeriesIcon, path: '/series' },
        { name: 'Sports Center', icon: Trophy, path: '/sports' },
    ];

    const personalItems = [
        { name: 'Favorites', icon: Heart, path: '/favorites' },
        { name: 'Recently Watched', icon: History, path: '/recent' },
    ];

    return (
        <motion.aside
            initial={false}
            animate={{ width: isSidebarExpanded ? 280 : 80 }}
            className="flex flex-col bg-[#0f0f12] border-r border-white/5 h-full z-30 overflow-hidden"
        >
            <div className="p-4 flex flex-col h-full">
                {/* Logo Area */}
                <div className={cn(
                    "flex items-center mb-10 transition-all duration-300",
                    isSidebarExpanded ? "px-2" : "justify-center"
                )}>
                    <div className="w-10 h-10 rounded-xl overflow-hidden flex-shrink-0 border border-white/10 shadow-2xl">
                        <img
                            src={new URL('../assets/logo.png', import.meta.url).href}
                            alt="Nova Logo"
                            className="w-full h-full object-cover"
                        />
                    </div>
                    {isSidebarExpanded && (
                        <motion.span
                            initial={{ opacity: 0, x: -10 }}
                            animate={{ opacity: 1, x: 0 }}
                            className="text-xl font-black tracking-tighter ml-3 text-white italic"
                        >
                            NOVA
                        </motion.span>
                    )}
                </div>

                {/* Nav Items */}
                <nav className="space-y-2">
                    {navItems.map((item) => (
                        <NavLink
                            key={item.path}
                            to={item.path}
                            onClick={() => setSearchQuery('')}
                            className={({ isActive }) => cn(
                                "flex items-center px-3 py-3 rounded-xl transition-all duration-300 group relative",
                                isSidebarExpanded ? "justify-start" : "justify-center",
                                isActive ? "bg-white/10 text-white" : "text-zinc-500 hover:bg-white/5 hover:text-white"
                            )}
                        >
                            <item.icon size={22} className={cn(
                                "transition-all duration-300",
                                "group-hover:text-theme group-hover:scale-110",
                                !isSidebarExpanded && "scale-110"
                            )} />

                            {isSidebarExpanded && (
                                <motion.div
                                    initial={{ opacity: 0, x: -5 }}
                                    animate={{ opacity: 1, x: 0 }}
                                    className="ml-3 flex items-center justify-between flex-1"
                                >
                                    <span className="font-bold text-xs uppercase tracking-widest">{item.name}</span>
                                </motion.div>
                            )}

                            {!isSidebarExpanded && (
                                <div className="absolute left-full ml-4 px-2 py-1 bg-white text-black text-[10px] font-black rounded opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity whitespace-nowrap z-50">
                                    {item.name}
                                </div>
                            )}
                        </NavLink>
                    ))}
                </nav>

                <div className={cn(
                    "mt-10 mb-4 px-3 text-[10px] font-black text-zinc-700 uppercase tracking-[0.2em]",
                    !isSidebarExpanded && "text-center px-0 flex justify-center"
                )}>
                    {isSidebarExpanded ? "Personal" : "•••"}
                </div>

                <nav className="space-y-2">
                    {personalItems.map((item) => (
                        <NavLink
                            key={item.path}
                            to={item.path}
                            onClick={() => setSearchQuery('')}
                            className={({ isActive }) => cn(
                                "flex items-center px-3 py-3 rounded-xl transition-all duration-300 group relative",
                                isSidebarExpanded ? "justify-start" : "justify-center",
                                isActive ? "bg-white/10 text-white" : "text-zinc-500 hover:bg-white/5 hover:text-white"
                            )}
                        >
                            <item.icon size={22} className="group-hover:scale-110 transition-transform" />
                            {isSidebarExpanded && (
                                <motion.span
                                    initial={{ opacity: 0, x: -5 }}
                                    animate={{ opacity: 1, x: 0 }}
                                    className="ml-3 font-bold text-xs uppercase tracking-widest"
                                >
                                    {item.name}
                                </motion.span>
                            )}
                        </NavLink>
                    ))}
                </nav>

                <div className="mt-auto pt-10 space-y-2">
                    <NavLink
                        to="/settings"
                        onClick={() => setSearchQuery('')}
                        className={({ isActive }) => cn(
                            "flex items-center px-3 py-3 rounded-xl transition-all w-full",
                            isSidebarExpanded ? "justify-start" : "justify-center",
                            isActive ? "bg-white/10 text-white" : "text-zinc-500 hover:bg-white/5 hover:text-white"
                        )}
                    >
                        <SettingsIcon size={22} />
                        {isSidebarExpanded && (
                            <span className="ml-3 font-bold text-xs uppercase tracking-widest">Settings</span>
                        )}
                    </NavLink>

                    <button
                        onClick={toggleSidebar}
                        className={cn(
                            "flex items-center px-3 py-3 rounded-xl text-zinc-500 hover:bg-theme/10 hover:text-theme transition-all w-full border border-dashed border-white/5 hover:border-theme/30",
                            isSidebarExpanded ? "justify-start" : "justify-center"
                        )}
                    >
                        {isSidebarExpanded ? <ChevronLeft size={22} /> : <ChevronRight size={22} />}
                        {isSidebarExpanded && (
                            <span className="ml-3 font-bold text-xs uppercase tracking-widest">Collapse</span>
                        )}
                    </button>
                </div>
            </div>
        </motion.aside>
    );
};

export default Sidebar;
