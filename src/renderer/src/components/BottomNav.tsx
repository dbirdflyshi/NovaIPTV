import React from 'react';
import { NavLink } from 'react-router-dom';
import { Tv, Film, Layers as SeriesIcon, Trophy, Settings } from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { useAppStore } from '../store/useAppStore';

function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs));
}

const BottomNav: React.FC = () => {
    const { setSearchQuery } = useAppStore();

    const navItems = [
        { name: 'Live', icon: Tv, path: '/live' },
        { name: 'Movies', icon: Film, path: '/movies' },
        { name: 'Series', icon: SeriesIcon, path: '/series' },
        { name: 'Sports', icon: Trophy, path: '/sports' },
        { name: 'Settings', icon: Settings, path: '/settings' },
    ];

    return (
        <nav className="fixed bottom-0 left-0 right-0 h-20 bg-black/80 backdrop-blur-2xl border-t border-white/5 flex items-center justify-around px-2 z-50 pb-safe">
            {navItems.map((item) => (
                <NavLink
                    key={item.path}
                    to={item.path}
                    onClick={() => setSearchQuery('')}
                    className={({ isActive }) => cn(
                        "flex flex-col items-center justify-center space-y-1 w-16 h-full transition-all duration-300",
                        isActive ? "text-theme" : "text-zinc-500 hover:text-white"
                    )}
                >
                    <item.icon size={22} className={cn(
                        "transition-transform duration-300",
                        "hover:scale-110"
                    )} />
                    <span className="text-[10px] font-bold uppercase tracking-widest">{item.name}</span>
                </NavLink>
            ))}
        </nav>
    );
};

export default BottomNav;
