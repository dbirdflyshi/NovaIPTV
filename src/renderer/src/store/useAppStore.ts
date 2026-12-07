import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import { Category, LiveStream, Movie, Series, SessionData } from '../types/iptv'
import { XStreamClient } from '../api/XStreamClient'
import { M3UClient } from '../api/M3UClient'
import { isElectron } from '../utils/platform'
import { playlistCacheKey } from '../utils/catalog'

// Custom storage engine for Zustand persistence using Electron's file system if available
const persistentStorage = {
  getItem: async (name: string): Promise<string | null> => {
    if (isElectron()) {
      // @ts-ignore: IPC call to load settings from file system
      const data = await window.electron.ipcRenderer.invoke('iptv-load-settings')
      if (data) {
        // Zustand expects a string representing { state: ..., version: ... }
        // Our main process returns the full object that was saved.
        return JSON.stringify({ state: data.state, version: data.version || 0 })
      }
    }
    return localStorage.getItem(name)
  },
  setItem: async (name: string, value: string): Promise<void> => {
    if (isElectron()) {
      try {
        const parsed = JSON.parse(value)
        // @ts-ignore: IPC call to save settings to file system
        // Send the WHOLE object (state + version) to be saved
        await window.electron.ipcRenderer.invoke('iptv-save-settings', parsed)
      } catch (e) {
        console.error('Failed to save settings via IPC', e)
      }
    }
    localStorage.setItem(name, value)
  },
  removeItem: async (name: string): Promise<void> => {
    localStorage.removeItem(name)
  }
}

interface AppState {
  session: SessionData | null
  client: XStreamClient | M3UClient | null
  accounts: SessionData[]
  themeColor: string
  recentlyWatched: (Movie | Series | LiveStream)[]
  favorites: {
    live: number[]
    movies: number[]
    series: number[]
  }
  liveCategories: Category[]
  vodCategories: Category[]
  seriesCategories: Category[]
  allLiveStreams: LiveStream[]
  allVodStreams: Movie[]
  allSeriesStreams: Series[]
  searchQuery: string
  activeStream: {
    url: string
    title: string
    type: 'live' | 'vod' | 'series'
    streamId?: number
  } | null
  selectedItemForDetails: { item: any; type: 'movies' | 'series' } | null
  followedLeagues: string[]
  selectedSportsCategory: string | null
  lastSync: number | null
  isSidebarExpanded: boolean
  customCategories: Record<string, { name: string; streamIds: number[] }>
  latinOnly: boolean
  showPosterTitles: boolean
  isAddingAccount: boolean
  leagueOrder: string[]
  uiScale: number
  pipStream: {
    url: string
    title: string
    type: 'live' | 'vod' | 'series'
    streamId?: number
  } | null
  isGuideOpen: boolean
  isEPGOpen: boolean
  streamFormat: 'ts' | 'm3u8'

  // Actions
  setSession: (session: SessionData) => void
  addAccount: (session: SessionData) => void
  removeAccount: (connectionName: string) => void
  switchAccount: (connectionName: string) => void
  setThemeColor: (color: string) => void
  logout: () => void
  addToRecentlyWatched: (item: Movie | Series | LiveStream) => void
  toggleFavorite: (type: 'live' | 'movies' | 'series', id: number) => void
  setCategories: (type: 'live' | 'vod' | 'series', categories: Category[]) => void
  setAllStreams: (type: 'live' | 'vod' | 'series', streams: any[]) => void
  setSearchQuery: (query: string) => void
  setLatinOnly: (latinOnly: boolean) => void
  setShowPosterTitles: (showPosterTitles: boolean) => void
  setActiveStream: (
    stream: {
      url: string
      title: string
      type: 'live' | 'vod' | 'series'
      streamId?: number
    } | null
  ) => void
  setDetailsItem: (item: any, type: 'movies' | 'series') => void
  setFollowedLeagues: (leagues: string[]) => void
  toggleFollowLeague: (leagueId: string) => void
  setSelectedSportsCategory: (categoryId: string | null) => void
  getRecommendations: (type: 'movies' | 'series') => (Movie | Series)[]
  rehydrateClient: () => void
  saveCache: () => Promise<void>
  loadCache: () => Promise<boolean>
  toggleSidebar: () => void
  createCustomCategory: (name: string) => void
  deleteCustomCategory: (categoryId: string) => void
  addToCustomCategory: (categoryId: string, streamId: number) => void
  removeFromCustomCategory: (categoryId: string, streamId: number) => void
  setIsAddingAccount: (val: boolean) => void
  setLeagueOrder: (order: string[]) => void
  setUiScale: (scale: number) => void
  setPipStream: (
    stream: {
      url: string
      title: string
      type: 'live' | 'vod' | 'series'
      streamId?: number
    } | null
  ) => void
  toggleGuide: () => void
  toggleEPG: () => void
  setStreamFormat: (format: 'ts' | 'm3u8') => void
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      session: null,
      client: null,
      accounts: [],
      themeColor: '#dc2626', // Default Nova Red
      recentlyWatched: [],
      favorites: {
        live: [],
        movies: [],
        series: []
      },
      liveCategories: [],
      vodCategories: [],
      seriesCategories: [],
      allLiveStreams: [],
      allVodStreams: [],
      allSeriesStreams: [],
      searchQuery: '',
      activeStream: null,
      selectedItemForDetails: null,
      followedLeagues: [],
      selectedSportsCategory: null,
      lastSync: null,
      isSidebarExpanded: true,
      customCategories: {},
      latinOnly: false,
      showPosterTitles: true,
      isAddingAccount: false,
      leagueOrder: [],
      uiScale: 1,
      pipStream: null,
      isGuideOpen: false,
      isEPGOpen: false,
      streamFormat: 'ts',

      setSession: (session) => {
        const client =
          session.type === 'm3u'
            ? new M3UClient(session.url)
            : new XStreamClient(session, get().streamFormat)

        const accounts = get().accounts
        const exists = accounts.find((a) => a.connectionName === session.connectionName)
        if (!exists) {
          set({ session, client, accounts: [...accounts, session], isAddingAccount: false })
        } else {
          set({ session, client, isAddingAccount: false })
        }
      },

      addAccount: (session) => {
        const accounts = [...get().accounts]
        if (!accounts.find((a) => a.connectionName === session.connectionName)) {
          set({ accounts: [...accounts, session] })
        }
      },

      removeAccount: (name) => {
        const currentAccounts = get().accounts
        const newAccounts = currentAccounts.filter((a) => a.connectionName !== name)
        const currentSession = get().session

        // If we are deleting the CURRENT active session
        if (currentSession?.connectionName === name) {
          if (newAccounts.length > 0) {
            // Fallback to the first available account
            set({ accounts: newAccounts })
            get().switchAccount(newAccounts[0].connectionName)
          } else {
            // No accounts left, clear session
            set({ accounts: newAccounts, session: null, client: null })
          }
        } else {
          // Deleting a non-active account, just update the list
          set({ accounts: newAccounts })
        }
      },

      switchAccount: (name) => {
        const account = get().accounts.find((a) => a.connectionName === name)
        if (account) {
          const client =
            account.type === 'm3u'
              ? new M3UClient(account.url)
              : new XStreamClient(account, get().streamFormat)
          set({
            session: account,
            client,
            liveCategories: [],
            vodCategories: [],
            seriesCategories: [],
            allLiveStreams: [],
            allVodStreams: [],
            allSeriesStreams: [],
            lastSync: null
          })
        }
      },

      setThemeColor: (themeColor) => set({ themeColor }),

      logout: () => set({ session: null, client: null }),

      addToRecentlyWatched: (item) => {
        const current = get().recentlyWatched
        // Keep unique, add to front, limit to 20
        const filtered = current.filter((i) => {
          if ('stream_id' in i && 'stream_id' in item) return i.stream_id !== item.stream_id
          if ('series_id' in i && 'series_id' in item) return i.series_id !== item.series_id
          return true
        })
        set({ recentlyWatched: [item, ...filtered].slice(0, 20) })
      },

      toggleFavorite: (type, id) => {
        const favorites = { ...get().favorites }
        const index = favorites[type].indexOf(id)
        if (index > -1) {
          favorites[type].splice(index, 1)
        } else {
          favorites[type].push(id)
        }
        set({ favorites })
      },

      setCategories: (type, categories) => {
        if (type === 'live') set({ liveCategories: categories })
        if (type === 'vod') set({ vodCategories: categories })
        if (type === 'series') set({ seriesCategories: categories })
      },

      setAllStreams: (type, streams) => {
        if (type === 'live') set({ allLiveStreams: streams })
        if (type === 'vod') set({ allVodStreams: streams })
        if (type === 'series') set({ allSeriesStreams: streams })
      },

      setSearchQuery: (query) => set({ searchQuery: query }),

      setLatinOnly: (latinOnly) => set({ latinOnly }),
      setShowPosterTitles: (showPosterTitles) => set({ showPosterTitles }),

      setFollowedLeagues: (followedLeagues) => set({ followedLeagues }),

      toggleFollowLeague: (leagueId) => {
        const followedLeagues = [...get().followedLeagues]
        const index = followedLeagues.indexOf(leagueId)
        if (index > -1) {
          followedLeagues.splice(index, 1)
        } else {
          followedLeagues.push(leagueId)
        }
        set({ followedLeagues })
      },

      setSelectedSportsCategory: (categoryId) => set({ selectedSportsCategory: categoryId }),

      setActiveStream: (stream) => {
        const state = get()
        // If we are opening a NEW stream (not just closing one), clear PiP
        if (stream && state.pipStream) {
          set({ activeStream: stream, pipStream: null })
        } else {
          set({ activeStream: stream })
        }
      },

      setDetailsItem: (item, type) =>
        set({
          selectedItemForDetails: item ? { item, type } : null
        }),

      getRecommendations: (type) => {
        // Simple placeholder for now: return favorites of requested type from history
        return get().recentlyWatched.filter((item) => {
          if (type === 'movies') return 'stream_id' in item && !('stream_icon' in item) // Simplistic check
          return 'series_id' in item
        }) as (Movie | Series)[]
      },

      rehydrateClient: () => {
        const state = get()
        if (state.session) {
          const client =
            state.session.type === 'm3u'
              ? new M3UClient(state.session.url)
              : new XStreamClient(state.session, state.streamFormat)
          set({ client })
        }
      },

      saveCache: async () => {
        const {
          liveCategories,
          vodCategories,
          seriesCategories,
          allLiveStreams,
          allVodStreams,
          allSeriesStreams
        } = get()
        const data = {
          liveCategories,
          vodCategories,
          seriesCategories,
          allLiveStreams,
          allVodStreams,
          allSeriesStreams,
          version: 2,
          timestamp: Date.now()
        }

        const cacheKey = playlistCacheKey(get().session)
        if (isElectron()) {
          // @ts-ignore
          await window.electron.ipcRenderer.invoke('iptv-save-cache', { key: cacheKey, data })
        } else {
          localStorage.setItem(`iptv-playlist-cache:${cacheKey}`, JSON.stringify(data))
        }
        set({ lastSync: Date.now() })
      },

      loadCache: async () => {
        let data: any = null
        const cacheKey = playlistCacheKey(get().session)
        if (isElectron()) {
          // @ts-ignore
          data = await window.electron.ipcRenderer.invoke('iptv-load-cache', cacheKey)
        } else {
          const cached = localStorage.getItem(`iptv-playlist-cache:${cacheKey}`)
          if (cached) data = JSON.parse(cached)
        }

        if (!data || data.version !== 2) return false

        set({
          liveCategories: data.liveCategories || [],
          vodCategories: data.vodCategories || [],
          seriesCategories: data.seriesCategories || [],
          allLiveStreams: data.allLiveStreams || [],
          allVodStreams: data.allVodStreams || [],
          allSeriesStreams: data.allSeriesStreams || [],
          lastSync: data.timestamp
        })
        return true
      },

      toggleSidebar: () => set({ isSidebarExpanded: !get().isSidebarExpanded }),

      createCustomCategory: (name) => {
        const id = `custom_${Date.now()}`
        set({
          customCategories: {
            ...get().customCategories,
            [id]: { name, streamIds: [] }
          }
        })
      },

      deleteCustomCategory: (id) => {
        const customCategories = { ...get().customCategories }
        delete customCategories[id]
        set({ customCategories })
      },

      addToCustomCategory: (catId, streamId) => {
        const categories = { ...get().customCategories }
        if (categories[catId] && !categories[catId].streamIds.includes(streamId)) {
          categories[catId].streamIds.push(streamId)
          set({ customCategories: categories })
        }
      },

      removeFromCustomCategory: (catId, streamId) => {
        const categories = { ...get().customCategories }
        if (categories[catId]) {
          categories[catId].streamIds = categories[catId].streamIds.filter((id) => id !== streamId)
          set({ customCategories: categories })
        }
      },

      setIsAddingAccount: (isAddingAccount) => set({ isAddingAccount }),
      setLeagueOrder: (leagueOrder) => set({ leagueOrder }),
      setUiScale: (uiScale) => set({ uiScale }),
      setPipStream: (pipStream) => set({ pipStream }),
      toggleGuide: () => set({ isGuideOpen: !get().isGuideOpen }),
      toggleEPG: () => set({ isEPGOpen: !get().isEPGOpen }),
      setStreamFormat: (format) => {
        set({ streamFormat: format })
        get().rehydrateClient()
      }
    }),
    {
      name: 'iptv-storage',
      storage: createJSONStorage(() => persistentStorage),
      partialize: (state: AppState) =>
        ({
          session: state.session,
          accounts: state.accounts || [],
          themeColor: state.themeColor || '#dc2626',
          recentlyWatched: state.recentlyWatched,
          favorites: state.favorites,
          customCategories: state.customCategories,
          isSidebarExpanded: state.isSidebarExpanded,
          followedLeagues: state.followedLeagues,
          latinOnly: state.latinOnly,
          showPosterTitles: state.showPosterTitles !== false,
          leagueOrder: state.leagueOrder || [],
          uiScale: state.uiScale || 1,
          streamFormat: state.streamFormat || 'ts'
        }) as any
    }
  )
)
