import React, { useState, useEffect, useMemo } from 'react';
import { Trophy, Clock, Play, Search } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { LiveStream } from '../types/iptv';

const fuzzyMatch = (s1: any, s2: any) => {
    if (!s1 || !s2) return false;
    const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
    try {
        const n1 = normalize(String(s1));
        const n2 = normalize(String(s2));
        if (!n1 || !n2) return false;

        // Check if n2 is a short abbreviation (e.g., 3-4 chars)
        if (n2.length <= 4) {
            // Abbreviations should match as words or with boundaries
            const regex = new RegExp(`\\b${n2}\\b|[^a-z0-9]${n2}[^a-z0-9]`, 'i');
            return regex.test(String(s1));
        }

        // Check for partial matches or n2 being contained in n1
        return n1.includes(n2) || n2.includes(n1);
    } catch (e) {
        return false;
    }
};

const ESPN_LEAGUES = [
    { name: 'Premier League', slug: 'eng.1', sport: 'soccer', icon: <img src={new URL('../assets/icons/premier-league.png', import.meta.url).href} className="w-5 h-5 object-contain" alt="PL" /> },
    { name: 'La Liga', slug: 'esp.1', sport: 'soccer', icon: <img src={new URL('../assets/icons/la-liga.jpg', import.meta.url).href} className="w-5 h-5 object-contain" alt="LL" /> },
    { name: 'Champions League', slug: 'uefa.champions', sport: 'soccer', icon: <img src={new URL('../assets/icons/champions-league.jpg', import.meta.url).href} className="w-5 h-5 rounded-full object-cover" alt="UCL" /> },
    { name: 'NBA', slug: 'nba', sport: 'basketball', icon: <img src={new URL('../assets/icons/nba.png', import.meta.url).href} className="w-5 h-5 object-contain" alt="NBA" /> },
    { name: 'NFL', slug: 'nfl', sport: 'football', icon: <img src={new URL('../assets/icons/nfl.png', import.meta.url).href} className="w-5 h-5 object-contain" alt="NFL" /> },
    { name: 'MLB', slug: 'mlb', sport: 'baseball', icon: <img src={new URL('../assets/icons/mlb.png', import.meta.url).href} className="w-5 h-5 object-contain" alt="MLB" /> },
    { name: 'F1', slug: 'f1', sport: 'f1', icon: <img src={new URL('../assets/icons/f1.png', import.meta.url).href} className="w-8 h-4 object-contain" alt="F1" /> },
    { name: 'NHL', slug: 'nhl', sport: 'hockey', icon: <img src={new URL('../assets/icons/nhl.png', import.meta.url).href} className="w-5 h-5 object-contain" alt="NHL" /> },
    { name: 'Serie A', slug: 'ita.1', sport: 'soccer', icon: <img src={new URL('../assets/icons/serie-a.png', import.meta.url).href} className="w-5 h-5 object-contain" alt="SerieA" /> },
    { name: 'Bundesliga', slug: 'ger.1', sport: 'soccer', icon: <img src={new URL('../assets/icons/bundesliga.jpg', import.meta.url).href} className="w-5 h-5 object-contain" alt="BL" /> },
    { name: 'Ligue 1', slug: 'fra.1', sport: 'soccer', icon: <img src={new URL('../assets/icons/ligue-1.png', import.meta.url).href} className="w-5 h-5 object-contain" alt="L1" /> },
    { name: 'NCAA Football', slug: 'ncca.football', sport: 'football', icon: <img src={new URL('../assets/icons/ncaa.png', import.meta.url).href} className="w-5 h-5 object-contain" alt="NCAA" /> },
    { name: 'NCAA Basketball', slug: 'ncaa.mens.basketball', sport: 'basketball', icon: <img src={new URL('../assets/icons/ncaa-basketball.png', import.meta.url).href} className="w-5 h-5 object-contain" alt="NCAA" /> },
    { name: 'MLS', slug: 'usa.1', sport: 'soccer', icon: <img src={new URL('../assets/icons/mls.png', import.meta.url).href} className="w-5 h-5 object-contain" alt="MLS" /> },
    { name: 'FloSports', slug: 'flosports', sport: 'various', icon: <img src={new URL('../assets/icons/flosports.png', import.meta.url).href} className="w-5 h-5 object-contain" alt="Flo" /> },
];

const STABLE_LEAGUES = ESPN_LEAGUES.map(l => ({
    id: l.slug,
    name: l.name,
    sport: l.sport,
    icon: l.icon,
    isOfficial: l.slug !== 'flosports',
    iptvCategoryId: undefined as number | undefined
}));

const cleanEpgTitle = (title: string) => {
    // Remove common meaningless codes (e.g., numeric IDs, bracketed IDs)
    let cleaned = title.replace(/\[\d+\]/g, '').replace(/\b\d{5,}\b/g, '').trim();
    // Remove leading/trailing special chars
    cleaned = cleaned.replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9]+$/g, '');
    return cleaned;
};

const isMeaninglessCode = (title: string) => {
    // If it's just numbers, or just a few chars + numbers, it's a code
    const cleaned = title.trim();
    if (/^\d+$/.test(cleaned)) return true;
    if (/^[A-Z0-9]{4,8}$/.test(cleaned) && /\d/.test(cleaned)) return true;
    return false;
};

const SportsEventCard: React.FC<{
    espnMatch: any;
    streams?: LiveStream[];
    epgData: Record<number, any>;
}> = ({ espnMatch, streams, epgData }) => {
    const { client, setActiveStream } = useAppStore();
    const [selectedStreamIndex, setSelectedStreamIndex] = React.useState(0);

    const activeStream = streams?.[selectedStreamIndex];

    const handlePlay = (stream: LiveStream) => {
        if (!client) return;
        setActiveStream({
            url: client.getLiveStreamUrl(stream.stream_id),
            title: stream.name,
            type: 'live'
        });
    };

    const homeTeam = espnMatch?.competitions?.[0]?.competitors?.find(c => c.homeAway === 'home');
    const awayTeam = espnMatch?.competitions?.[0]?.competitors?.find(c => c.homeAway === 'away');
    const status = espnMatch?.status?.type?.state;
    const isLive = status === 'in';
    const displayTime = espnMatch?.status?.type?.shortDetail;

    return (
        <div className={`glass-surface p-6 rounded-[32px] group hover:bg-white/10 transition-all border relative overflow-hidden h-full flex flex-col shadow-2xl ${streams && streams.length > 0 ? 'border-theme/20' : 'border-white/5 opacity-80'}`}>
            <div className="flex items-center justify-between mb-6 z-10">
                <div className={`flex items-center space-x-2 text-[10px] font-black uppercase tracking-widest px-3 py-1.5 rounded-full border shadow-lg ${isLive ? 'text-white bg-theme border-theme/20 shadow-theme/20' : 'text-zinc-500 bg-white/5 border-white/5'}`}>
                    {isLive && <span className="animate-pulse w-1.5 h-1.5 bg-white rounded-full shadow-[0_0_8px_rgba(255,255,255,0.8)]" />}
                    <span>{isLive ? 'Match Live' : 'Upcoming'}</span>
                </div>
                {displayTime && (
                    <div className="text-[10px] font-black text-zinc-400 flex items-center bg-white/5 px-3 py-1.5 rounded-full border border-white/5 backdrop-blur-md">
                        <Clock size={12} className="mr-2 text-zinc-500" />
                        {displayTime}
                    </div>
                )}
            </div>

            <div className="flex-1 space-y-8 z-10">
                <div className="flex flex-col items-center space-y-6">
                    <div className="flex items-center justify-between w-full px-2">
                        {/* Home Team */}
                        <div className="flex flex-col items-center space-y-3 w-1/3">
                            <div className="w-20 h-20 bg-white/5 rounded-3xl flex items-center justify-center border border-white/10 shadow-2xl backdrop-blur-xl group-hover:scale-110 transition-transform duration-500 overflow-hidden p-2">
                                {homeTeam?.team?.logo ? (
                                    <img src={homeTeam.team.logo} alt="" className="w-14 h-14 object-contain drop-shadow-2xl filter brightness-110" />
                                ) : (
                                    <Trophy size={32} className="text-zinc-700" />
                                )}
                            </div>
                            <span className="text-[11px] font-black text-center text-zinc-300 uppercase tracking-tighter line-clamp-2 h-8">
                                {homeTeam?.team?.displayName}
                            </span>
                        </div>

                        {/* Score/VS */}
                        <div className="flex flex-col items-center justify-center space-y-2">
                            {isLive || status === 'post' ? (
                                <div className="flex flex-col items-center">
                                    <span className="text-3xl font-black text-white italic tracking-tighter drop-shadow-[0_0_15px_rgba(255,255,255,0.3)]">
                                        {homeTeam?.score} - {awayTeam?.score}
                                    </span>
                                    <span className="text-[9px] font-black text-theme uppercase tracking-widest animate-pulse">
                                        {espnMatch.status?.displayClock}
                                    </span>
                                </div>
                            ) : (
                                <span className="text-3xl font-black italic text-zinc-800 tracking-tighter px-4">VS</span>
                            )}
                        </div>

                        {/* Away Team */}
                        <div className="flex flex-col items-center space-y-3 w-1/3">
                            <div className="w-20 h-20 bg-white/5 rounded-3xl flex items-center justify-center border border-white/10 shadow-2xl backdrop-blur-xl group-hover:scale-110 transition-transform duration-500 overflow-hidden p-2">
                                {awayTeam?.team?.logo ? (
                                    <img src={awayTeam.team.logo} alt="" className="w-14 h-14 object-contain drop-shadow-2xl filter brightness-110" />
                                ) : (
                                    <Trophy size={32} className="text-zinc-700" />
                                )}
                            </div>
                            <span className="text-[11px] font-black text-center text-zinc-300 uppercase tracking-tighter line-clamp-2 h-8">
                                {awayTeam?.team?.displayName}
                            </span>
                        </div>
                    </div>
                </div>

                {streams && streams.length > 0 ? (
                    <div className="space-y-3">
                        <div className="bg-theme/10 rounded-2xl p-4 border border-theme/10 backdrop-blur-sm">
                            <div className="flex items-center justify-between mb-2">
                                <div className="flex items-center space-x-2">
                                    <span className="w-1.5 h-1.5 bg-theme rounded-full animate-pulse" />
                                    <span className="text-[9px] font-black text-theme uppercase tracking-widest">{streams.length} Feeds Found</span>
                                </div>
                                <span className="text-[8px] font-bold text-zinc-600 uppercase">Feed {selectedStreamIndex + 1} of {streams.length}</span>
                            </div>

                            <div className="space-y-2 max-h-32 overflow-y-auto pr-2 custom-scrollbar">
                                {streams.map((s, idx) => {
                                    const epg = epgData[s.stream_id];
                                    return (
                                        <button
                                            key={s.stream_id}
                                            onClick={() => setSelectedStreamIndex(idx)}
                                            className={`w-full text-left p-2 rounded-xl transition-all border ${selectedStreamIndex === idx ? 'bg-white/10 border-white/20' : 'bg-transparent border-transparent hover:bg-white/5'}`}
                                        >
                                            <p className={`text-[10px] font-black uppercase italic truncate ${selectedStreamIndex === idx ? 'text-white' : 'text-zinc-500'}`}>
                                                {s.name}
                                            </p>
                                            {epg && !isMeaninglessCode(epg.title) && (
                                                <p className="text-[8px] font-bold text-zinc-600 line-clamp-1 italic uppercase">
                                                    {cleanEpgTitle(epg.title)}
                                                </p>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        <button
                            onClick={() => activeStream && handlePlay(activeStream)}
                            disabled={!activeStream}
                            className="w-full btn-premium flex items-center justify-center space-x-3 py-4 group/btn relative overflow-hidden active:scale-95 transition-all shadow-[0_10px_20px_-5px_color-mix(in_srgb,var(--theme-primary),transparent_80%)]"
                        >
                            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent -translate-x-full group-hover/btn:animate-shimmer" />
                            <Play size={20} fill="currentColor" className="group-hover/btn:scale-125 transition-transform duration-300 drop-shadow-xl" />
                            <span className="font-black uppercase tracking-[0.2em] text-[10px] text-white">Enter Arena</span>
                        </button>
                    </div>
                ) : (
                    <div className="flex flex-col space-y-4">
                        <div className="bg-black/20 rounded-2xl p-4 border border-white/5 backdrop-blur-sm flex items-center justify-center">
                            <span className="text-[9px] font-black text-zinc-600 uppercase tracking-[0.2em]">Signal Search...</span>
                        </div>
                        <div className="w-full py-4 text-center border border-dashed border-white/10 rounded-2xl">
                            <span className="text-[9px] font-black text-zinc-700 uppercase tracking-widest">No matching feed found</span>
                        </div>
                    </div>
                )}
            </div>

            {/* Aesthetic Overlays */}
            <div className="absolute top-0 right-0 w-32 h-32 bg-theme/10 blur-[60px] rounded-full pointer-events-none group-hover:bg-theme/20 transition-all duration-700" />
            <div className="absolute inset-0 border border-white/5 rounded-[32px] pointer-events-none" />
        </div>
    );
};

const SportsCenter: React.FC = () => {
    const { client, liveCategories, selectedSportsCategory, setSelectedSportsCategory, setActiveStream, leagueOrder } = useAppStore();
    const [sportsStreams, setSportsStreams] = useState<LiveStream[]>([]);
    const [epgData, setEpgData] = useState<Record<number, any>>({});
    const [espnEvents, setEspnEvents] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [timeFilter, setTimeFilter] = useState<'current' | 'today' | 'later'>('current');
    const [floSearch, setFloSearch] = useState('');

    // Official leagues list
    const officialLeagues = useMemo(() => {
        const base = [...STABLE_LEAGUES];

        if (leagueOrder && leagueOrder.length > 0) {
            return base.sort((a, b) => {
                const idxA = leagueOrder.indexOf(a.id);
                const idxB = leagueOrder.indexOf(b.id);
                if (idxA === -1 && idxB === -1) return 0;
                if (idxA === -1) return 1;
                if (idxB === -1) return -1;
                return idxA - idxB;
            });
        }
        return base;
    }, [leagueOrder]);

    const allLeaguesList = useMemo(() => officialLeagues, [officialLeagues]);

    const activeLeague = useMemo(() =>
        allLeaguesList.find(l => l.id === selectedSportsCategory) || (selectedSportsCategory === null ? officialLeagues[0] : null)
        , [allLeaguesList, selectedSportsCategory, officialLeagues]);

    useEffect(() => {
        const fetchData = async () => {
            if (!client || !activeLeague) return;
            setLoading(true);
            setEpgData({}); // Clear old EPG data on league switch
            try {
                // 1. Special Case: FloSports Aggregation
                if (activeLeague.id === 'flosports') {
                    const floCats = liveCategories.filter(c => c.category_name.toLowerCase().includes('flo'));
                    const streams = await Promise.all(
                        floCats.map(c => (client as any).getLiveStreams(c.category_id))
                    );
                    const flattened = streams.flat().slice(0, 300);
                    setSportsStreams(flattened);
                    setEspnEvents([]);
                    setLoading(false);
                    return;
                }

                // 2. Fetch ESPN Data and IPTV Streams in parallel
                const [eventsRes, streamsRes] = await Promise.all([
                    (async () => {
                        if (!activeLeague.isOfficial || activeLeague.sport === 'various') return [];
                        try {
                            const d = new Date();
                            const yesterday = new Date(d); yesterday.setDate(d.getDate() - 1);
                            const future = new Date(d); future.setDate(d.getDate() + 3);

                            const formatDate = (date: Date) => date.toISOString().split('T')[0].replace(/-/g, '');
                            const dateRange = `${formatDate(yesterday)}-${formatDate(future)}`;

                            const sportsPath = activeLeague.id === 'f1' ? 'racing' : activeLeague.sport;
                            const leagueId = (activeLeague.id === 'ncca.football' || activeLeague.id === 'ncaa.mens.basketball')
                                ? (activeLeague.id === 'ncca.football' ? 'college-football' : 'mens-college-basketball')
                                : activeLeague.id;

                            const baseUrl = `https://site.api.espn.com/apis/site/v2/sports/${sportsPath}/${leagueId}/scoreboard`;
                            const rangeUrl = `${baseUrl}?dates=${dateRange}`;
                            // Try range first
                            let res = await fetch(rangeUrl);
                            if (!res.ok) res = await fetch(baseUrl);
                            const data = await res.json();
                            return data.events || [];
                        } catch (e) { return []; }
                    })(),
                    (async () => {
                        let idToFetch = activeLeague.iptvCategoryId;
                        if (!idToFetch) {
                            const match = liveCategories.find(c => c.category_name.toLowerCase().includes(activeLeague.name.toLowerCase()));
                            if (match) idToFetch = match.category_id as any;
                        }
                        if (idToFetch) return await (client as any).getLiveStreams(idToFetch);
                        return [];
                    })()
                ]);

                setEspnEvents(eventsRes);
                const slicedStreams = streamsRes.slice(0, 200);
                setSportsStreams(slicedStreams);

                // RELEASE LOADING SPINNER EARLY
                setLoading(false);

                // 2. BACKGROUND EPG fetching (Non-blocking)
                const targetStreams = slicedStreams.slice(0, 20);
                for (const s of targetStreams) {
                    try {
                        const data = await client.getShortEPG(s.stream_id);
                        if (data?.epg_listings?.[0]) {
                            const listing = data.epg_listings[0];
                            if (!isMeaninglessCode(listing.title)) {
                                setEpgData(prev => ({ ...prev, [s.stream_id]: listing }));
                            }
                        }
                    } catch (e) { }
                    // Shorter delay since we are non-blocking
                    await new Promise(r => setTimeout(r, 200));
                }
            } catch (err) {
                console.error(err);
                setLoading(false);
            }
        };
        fetchData();
    }, [client, activeLeague, liveCategories]);

    // Optimized Global Stream Index
    const globalSportsIndex = useMemo(() => {
        const allStreams = useAppStore.getState().allLiveStreams;
        if (!activeLeague) return [];

        const leagueKeywords = [activeLeague.name, activeLeague.sport, 'espn', 'fox', 'sky', 'nbc', 'bein'].map(k => k.toLowerCase());

        return allStreams
            .filter(s => {
                const nameLower = s.name.toLowerCase();
                return leagueKeywords.some(k => nameLower.includes(k));
            })
            .map(s => ({
                ...s,
                nameLower: s.name.toLowerCase()
            }));
    }, [activeLeague]);

    // 3. Optimization: Pre-calculate matched streams for all events
    const eventMatches = useMemo(() => {
        const matches: Record<string, LiveStream[]> = {};
        if (!activeLeague?.isOfficial || espnEvents.length === 0) return matches;

        const leagueKeywords = activeLeague?.id === 'nba' ? ['nba'] : [];
        const allRelevantStreams = [...sportsStreams, ...globalSportsIndex];
        const uniqueStreams = Array.from(new Map(allRelevantStreams.map(s => [String(s.stream_id), s])).values());

        espnEvents.forEach(event => {
            const competitors = event.competitions?.[0]?.competitors;
            if (!competitors) return;
            const home = competitors.find(c => c.homeAway === 'home')?.team;
            const away = competitors.find(c => c.homeAway === 'away')?.team;
            if (!home || !away) return;

            const homeVars = [home.displayName, home.name, home.shortDisplayName, home.abbreviation, home.location].filter(Boolean);
            const awayVars = [away.displayName, away.name, away.shortDisplayName, away.abbreviation, away.location].filter(Boolean);
            const allVars = [...homeVars, ...awayVars];

            const strongMatch: LiveStream[] = [];
            const weakMatch: LiveStream[] = [];

            uniqueStreams.forEach(s => {
                const epg = epgData[s.stream_id];
                const nameToTest = (s as any).nameLower || s.name.toLowerCase();
                const epgToTest = epg?.title?.toLowerCase() || '';

                let hasHome = false;
                let hasAway = false;
                let hasLeague = leagueKeywords.length === 0;

                for (const kw of leagueKeywords) {
                    if (nameToTest.includes(kw) || epgToTest.includes(kw)) {
                        hasLeague = true;
                        break;
                    }
                }
                if (!hasLeague) return;

                for (const v of allVars) {
                    if (fuzzyMatch(nameToTest, v) || fuzzyMatch(epgToTest, v)) {
                        if (homeVars.includes(v)) hasHome = true;
                        else hasAway = true;
                    }
                    if (hasHome && hasAway) break;
                }

                if (hasHome && hasAway) strongMatch.push(s);
                else if (hasHome || hasAway) weakMatch.push(s);
            });

            matches[event.id] = strongMatch.length > 0 ? strongMatch : weakMatch;
        });
        return matches;
    }, [espnEvents, sportsStreams, globalSportsIndex, epgData, activeLeague]);

    const [now, setNow] = useState(new Date());

    useEffect(() => {
        const timer = setInterval(() => setNow(new Date()), 60000);
        return () => clearInterval(timer);
    }, []);

    const categorizedEvents = useMemo(() => {
        const groups = {
            current: [] as any[],
            today: [] as any[],
            later: [] as any[]
        };

        if (activeLeague?.isOfficial) {
            espnEvents.forEach(event => {
                if (!event.date) return;
                const matchDate = new Date(event.date);
                const status = event.status?.type?.state;

                const isLive = status === 'in';
                const isToday = matchDate.toLocaleDateString() === now.toLocaleDateString();
                const isFuture = matchDate > now;
                const isFinished = status === 'post';
                const finishedRecently = isFinished && (now.getTime() - matchDate.getTime() < 4 * 60 * 60 * 1000); // 4h buffer from start (roughly 1h after finish)

                // Current: Live now OR starting very soon (within 30 mins)
                const isStartingSoon = isFuture && (matchDate.getTime() - now.getTime() < 30 * 60 * 1000);
                if (isLive || isStartingSoon) {
                    groups.current.push(event);
                }

                // Today: Anything on this local calendar day that is live, future, or finished recently
                if (isToday && (isLive || isFuture || finishedRecently)) {
                    groups.today.push(event);
                }

                // Later: Anything starting after today
                const isBeyondToday = matchDate.getTime() > now.getTime() && !isToday;
                if (isBeyondToday) {
                    groups.later.push(event);
                }
            });
        }

        return groups;
    }, [espnEvents, activeLeague, now]);

    const categorizedStreams = useMemo(() => {
        const groups = {
            current: [] as LiveStream[],
            today: [] as LiveStream[],
            later: [] as LiveStream[]
        };

        if (!activeLeague?.isOfficial) {
            sportsStreams.forEach(stream => {
                const epg = epgData[stream.stream_id];
                if (epg && epg.start) {
                    const start = new Date(epg.start * 1000);
                    const isToday = start.toLocaleDateString() === now.toLocaleDateString();
                    const isFuture = start > now;

                    if (isToday) {
                        groups.today.push(stream);
                        // Current if it started in past or starts in next 30 mins
                        if (start <= now || (start.getTime() - now.getTime() < 30 * 60 * 1000)) {
                            groups.current.push(stream);
                        }
                    } else if (isFuture) {
                        groups.later.push(stream);
                    }
                } else {
                    // No EPG: assume Current (common for IPTV live categories)
                    groups.current.push(stream);
                }
            });
        }

        return groups;
    }, [sportsStreams, epgData, activeLeague, now]);

    const activeEvents = categorizedEvents[timeFilter];
    const rawActiveStreams = categorizedStreams[timeFilter];

    const activeStreams = useMemo(() => {
        if (activeLeague?.id === 'flosports' && floSearch) {
            const query = floSearch.toLowerCase();
            return rawActiveStreams.filter(s => s.name.toLowerCase().includes(query));
        }
        return rawActiveStreams;
    }, [rawActiveStreams, activeLeague, floSearch]);

    return (
        <div className="flex h-full bg-[#0a0a0c] overflow-hidden">
            {/* Sidebar Filter - Fixed height, independent scroll */}
            <div className="w-80 border-r border-white/5 bg-[#0d0d0f] flex flex-col h-full overflow-hidden">
                <div className="p-6 space-y-8 flex flex-col h-full">
                    <div className="flex items-center space-x-3">
                        <Trophy className="text-theme" size={24} />
                        <h2 className="text-lg font-black uppercase tracking-tighter text-white">Sports Center</h2>
                    </div>

                    {/* Top Leagues */}
                    <div className="flex flex-col space-y-4 flex-1 min-h-0">
                        <span className="text-[10px] font-black uppercase tracking-widest text-zinc-500 px-3">Top Leagues</span>
                        <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar">
                            <div className="space-y-1">
                                {officialLeagues.map(league => {
                                    const isSelected = selectedSportsCategory === league.id || (selectedSportsCategory === null && league.id === officialLeagues[0].id);
                                    return (
                                        <div
                                            key={league.id}
                                            className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl transition-colors group cursor-pointer ${isSelected ? 'bg-theme/10 text-white border border-theme/20 shadow-[0_0_20px_rgba(var(--theme-primary-rgb),0.1)]' : 'text-zinc-500 hover:bg-white/5 border border-transparent hover:text-white'}`}
                                            onClick={() => setSelectedSportsCategory(league.id)}
                                        >
                                            <div className="flex items-center space-x-3 flex-1 min-w-0">
                                                <span className="text-lg">{league.icon}</span>
                                                <span className="text-xs font-black uppercase tracking-widest truncate">{league.name}</span>
                                            </div>
                                            {isSelected && (
                                                <div className="w-1.5 h-1.5 bg-theme rounded-full animate-pulse shadow-[0_0_10px_var(--theme-primary)] flex-shrink-0" />
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Main Content - Independent Scroll */}
            <div className="flex-1 h-full overflow-y-auto custom-scrollbar p-10">
                <div className="max-w-7xl mx-auto space-y-10">
                    <header className="flex items-center justify-between">
                        <div className="space-y-1">
                            <h1 className="text-3xl font-black text-white uppercase tracking-tighter italic">
                                {activeLeague?.name || 'Live Matches'}
                            </h1>
                            {activeLeague?.id === 'flosports' && (
                                <div className="mt-4 relative group">
                                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                        <Search size={14} className="text-zinc-500 group-focus-within:text-theme transition-colors" />
                                    </div>
                                    <input
                                        type="text"
                                        placeholder="Search FloSports Matches..."
                                        value={floSearch}
                                        onChange={(e) => setFloSearch(e.target.value)}
                                        className="bg-white/5 border border-white/10 rounded-xl py-2 pl-10 pr-4 text-xs text-white placeholder-zinc-600 focus:outline-none focus:border-theme/50 focus:ring-1 focus:ring-theme/50 w-64 transition-all"
                                    />
                                </div>
                            )}
                            <div className="flex items-center space-x-2 text-zinc-500">
                                <span className="text-xs font-bold">{activeEvents.length + activeStreams.length} events active</span>
                            </div>
                        </div>

                        {/* Premium Segmented Control */}
                        <div className="flex bg-white/5 p-1 rounded-2xl border border-white/10 backdrop-blur-xl">
                            {[
                                { id: 'current', label: 'Current Matches', icon: <span className="w-1.5 h-1.5 bg-theme rounded-full animate-pulse mr-2" />, count: activeLeague?.isOfficial ? categorizedEvents.current.length : categorizedStreams.current.length },
                                { id: 'today', label: 'Today', count: activeLeague?.isOfficial ? categorizedEvents.today.length : categorizedStreams.today.length },
                                { id: 'later', label: 'Later', count: activeLeague?.isOfficial ? categorizedEvents.later.length : categorizedStreams.later.length }
                            ].map((tab) => (
                                <button
                                    key={tab.id}
                                    onClick={() => setTimeFilter(tab.id as any)}
                                    className={`relative px-6 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center ${timeFilter === tab.id ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'}`}
                                >
                                    {timeFilter === tab.id && (
                                        <div className="absolute inset-0 bg-theme/20 border border-theme/20 rounded-xl shadow-[0_0_20px_color-mix(in_srgb,var(--theme-primary),transparent_90%)]" />
                                    )}
                                    <div className="relative flex items-center">
                                        {tab.icon}
                                        {tab.label}
                                        <span className={`ml-2 px-1.5 py-0.5 rounded-md text-[8px] border ${timeFilter === tab.id ? 'bg-theme text-white border-theme/20' : 'bg-white/5 text-zinc-600 border-white/5'}`}>
                                            {tab.count}
                                        </span>
                                    </div>
                                </button>
                            ))}
                        </div>
                    </header>

                    {loading ? (
                        <div className="flex flex-col items-center justify-center py-24 space-y-4">
                            <div className="w-12 h-12 border-4 border-theme/20 border-t-theme rounded-full animate-spin" />
                            <p className="text-zinc-500 font-bold uppercase tracking-widest text-xs">Syncing Match Data...</p>
                        </div>
                    ) : (
                        <div className="grid grid-cols-[repeat(auto-fill,minmax(400px,1fr))] gap-8 pb-20">
                            {activeLeague?.isOfficial ? (
                                activeEvents.length > 0 ? (
                                    activeEvents.map((event) => (
                                        <SportsEventCard
                                            key={event.id}
                                            espnMatch={event}
                                            streams={eventMatches[event.id]}
                                            epgData={epgData}
                                        />
                                    ))
                                ) : (
                                    <div className="col-span-full py-20 flex flex-col items-center justify-center space-y-4 opacity-50">
                                        <div className="p-6 rounded-full bg-white/5 border border-white/10">
                                            <Clock size={48} className="text-zinc-700" />
                                        </div>
                                        <p className="text-zinc-500 font-black uppercase tracking-[0.2em] text-xs">No matches found for this period</p>
                                    </div>
                                )
                            ) : (
                                activeStreams.length > 0 ? (
                                    activeStreams.map((stream) => {
                                        const epg = epgData[stream.stream_id];
                                        return (
                                            <div key={stream.stream_id} className="glass-surface p-8 rounded-[38px] group hover:bg-white/10 transition-all border border-white/5 relative overflow-hidden flex flex-col h-[380px] shadow-2xl">
                                                <div className="flex items-center justify-between mb-8 z-10">
                                                    <div className="flex items-center space-x-2 text-[10px] font-black uppercase tracking-widest px-3 py-1.5 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20 shadow-lg">
                                                        <span className="w-1.5 h-1.5 bg-blue-500 rounded-full animate-pulse shadow-[0_0_8px_rgba(59,130,246,0.8)]" />
                                                        <span>Live Stream</span>
                                                    </div>
                                                    <div className="text-[10px] font-black text-zinc-500 bg-white/5 px-3 py-1.5 rounded-full border border-white/5">
                                                        FEED_ID: {stream.stream_id}
                                                    </div>
                                                </div>

                                                <div className="flex-1 space-y-4 z-10">
                                                    <div className="w-20 h-20 bg-gradient-to-br from-white/10 to-transparent rounded-3xl flex items-center justify-center border border-white/10 shadow-2xl backdrop-blur-xl group-hover:scale-110 transition-transform duration-500 mb-6">
                                                        <Trophy size={36} className="text-zinc-500 group-hover:text-theme transition-colors" />
                                                    </div>
                                                    <h3 className="text-xl font-black text-white uppercase tracking-tighter italic leading-tight line-clamp-2">
                                                        {stream.name}
                                                    </h3>
                                                    {epg && !isMeaninglessCode(epg.title) && (
                                                        <div className="bg-theme/5 p-4 rounded-2xl border border-theme/10">
                                                            <p className="text-[10px] font-black text-theme uppercase tracking-widest mb-1 flex items-center">
                                                                <Clock size={12} className="mr-2" />
                                                                On Air Now
                                                            </p>
                                                            <p className="text-sm font-bold text-zinc-300 italic line-clamp-1">{cleanEpgTitle(epg.title)}</p>
                                                        </div>
                                                    )}
                                                </div>

                                                <button
                                                    onClick={() => setActiveStream({ url: client!.getLiveStreamUrl(stream.stream_id), title: stream.name, type: 'live' })}
                                                    className="w-full btn-premium flex items-center justify-center space-x-3 py-5 group/btn relative overflow-hidden active:scale-95 transition-all mt-8"
                                                >
                                                    <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent -translate-x-full group-hover/btn:animate-shimmer" />
                                                    <Play size={20} fill="currentColor" className="group-hover/btn:scale-125 transition-transform duration-300" />
                                                    <span className="font-black uppercase tracking-[0.2em] text-[10px] text-white">Start Broadcast</span>
                                                </button>

                                                {/* Aesthetic Glow */}
                                            </div>
                                        );
                                    })
                                ) : (
                                    <div className="col-span-full py-20 flex flex-col items-center justify-center space-y-4 opacity-50">
                                        <div className="p-6 rounded-full bg-white/5 border border-white/10">
                                            <Clock size={48} className="text-zinc-700" />
                                        </div>
                                        <p className="text-zinc-500 font-black uppercase tracking-[0.2em] text-xs">No streams found for this period</p>
                                    </div>
                                )
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default SportsCenter;
