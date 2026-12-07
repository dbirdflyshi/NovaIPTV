import React, { useState, useMemo, useEffect } from 'react'
import MovieRail from '../components/MovieRail'
import MovieGrid from '../components/MovieGrid'
import { useAppStore } from '../store/useAppStore'
import { filterByLatin } from '../utils/stringUtils'
import { sessionIdentity } from '../utils/catalog'
import { isLiveLikeItem } from '../utils/streamKind'
import { Filter, Loader2 } from 'lucide-react'
import { Category, Movie } from '../types/iptv'

const Movies: React.FC = () => {
  const { client, recentlyWatched, searchQuery, setDetailsItem, latinOnly } = useAppStore()
  const accountId = useAppStore((state) => sessionIdentity(state.session))
  const [categories, setCategories] = useState<Category[]>([])
  const [movies, setMovies] = useState<Movie[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isCategoryLoading, setIsCategoryLoading] = useState(false)
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null)

  const filteredCategories = useMemo(() => {
    return filterByLatin(categories, latinOnly)
  }, [categories, latinOnly])

  const handleMovieSelect = (item: any) => {
    setDetailsItem(item, 'movies')
  }

  useEffect(() => {
    setCategories([])
    setMovies([])
    setSelectedCategory(null)
  }, [accountId])

  useEffect(() => {
    let cancelled = false
    const fetchCategories = async () => {
      if (!client) return
      setIsLoading(true)
      try {
        const cats = await client.getVodCategories()
        if (cancelled) return
        const list = Array.isArray(cats) ? cats : []
        setCategories(list)
        setSelectedCategory((current) => {
          if (current && list.some((category) => String(category.category_id) === current)) {
            return current
          }
          return list.length > 0 ? String(list[0].category_id) : null
        })
      } catch (error) {
        console.error('Failed to fetch movie categories', error)
        if (!cancelled) setCategories([])
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }
    fetchCategories()
    return () => {
      cancelled = true
    }
  }, [client, accountId])

  useEffect(() => {
    let cancelled = false
    const fetchMovies = async () => {
      if (!client || !selectedCategory) {
        setMovies([])
        return
      }
      setIsCategoryLoading(true)
      try {
        const streams = await client.getVodStreams(selectedCategory)
        const list = (Array.isArray(streams) ? streams : []).filter((movie) => !isLiveLikeItem(movie))
        if (!cancelled) setMovies(list)
      } catch (error) {
        console.error('Failed to fetch movies', error)
        if (!cancelled) setMovies([])
      } finally {
        if (!cancelled) setIsCategoryLoading(false)
      }
    }
    fetchMovies()
    return () => {
      cancelled = true
    }
  }, [client, selectedCategory])

  const filteredMovies = useMemo(() => {
    const filtered = movies.filter((m) => {
      const matchesSearch = m.name.toLowerCase().includes(searchQuery.toLowerCase())
      return matchesSearch
    })
    return filterByLatin(filtered, latinOnly)
  }, [movies, searchQuery, latinOnly])

  return (
    <div className="pt-8">
      <div className="px-8 flex flex-col md:flex-row md:items-center justify-end gap-4">
        <div className="flex items-center space-x-4">
          <div className="flex items-center space-x-2 bg-white/5 border border-white/10 rounded-xl px-4 py-3">
            <Filter size={18} className="text-zinc-500" />
            <select
              className="bg-transparent border-none focus:ring-0 text-sm font-semibold outline-none cursor-pointer text-white"
              value={selectedCategory || ''}
              onChange={(e) => setSelectedCategory(e.target.value)}
            >
              {filteredCategories.map((cat) => (
                <option
                  key={String(cat.category_id)}
                  value={String(cat.category_id)}
                  className="bg-bg-secondary text-white"
                >
                  {cat.category_name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="mt-8">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-20">
            <Loader2 className="w-12 h-12 text-theme animate-spin mb-4" />
            <p className="text-zinc-500 font-medium italic uppercase tracking-widest text-xs">
              Syncing Movie Library...
            </p>
          </div>
        ) : isCategoryLoading ? (
          <div className="flex flex-col items-center justify-center py-20 animate-in fade-in duration-300">
            <Loader2 className="w-10 h-10 text-theme animate-spin mb-4" />
            <p className="text-zinc-500 font-bold uppercase tracking-[0.2em] text-[10px]">
              Scanning film archives...
            </p>
          </div>
        ) : (
          <>
            {recentlyWatched.length > 0 && searchQuery === '' && (
              <MovieRail
                title="Recently Watched"
                items={recentlyWatched
                  .filter((m) => 'stream_id' in m)
                  .map((m) => ({
                    id: (m as any).stream_id,
                    title: (m as any).name,
                    image: (m as any).stream_icon || (m as any).cover,
                    rating: (m as any).rating,
                    year: (m as any).added,
                    mediaType: 'movie' as const
                  }))}
                onSelectItem={handleMovieSelect}
              />
            )}

            <MovieGrid
              title="Available Movies"
              items={filteredMovies.map((m) => ({
                id: m.stream_id,
                title: m.name,
                image: m.stream_icon,
                rating: m.rating,
                year: m.added,
                mediaType: 'movie' as const
              }))}
              onSelectItem={handleMovieSelect}
            />
          </>
        )}
      </div>
    </div>
  )
}

export default Movies
