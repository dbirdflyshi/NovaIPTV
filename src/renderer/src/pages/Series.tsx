import React, { useState, useMemo, useEffect } from 'react'
import MovieRail from '../components/MovieRail'
import MovieGrid from '../components/MovieGrid'
import { useAppStore } from '../store/useAppStore'
import { filterByLatin } from '../utils/stringUtils'
import { sessionIdentity } from '../utils/catalog'
import { Filter, Loader2 } from 'lucide-react'
import { Category, Series } from '../types/iptv'

const SeriesPage: React.FC = () => {
  const { client, recentlyWatched, searchQuery, setDetailsItem, latinOnly } = useAppStore()
  const accountId = useAppStore((state) => sessionIdentity(state.session))
  const [categories, setCategories] = useState<Category[]>([])
  const [series, setSeries] = useState<Series[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isCategoryLoading, setIsCategoryLoading] = useState(false)
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null)

  const filteredCategoriesList = useMemo(() => {
    return filterByLatin(categories, latinOnly)
  }, [categories, latinOnly])

  const handleSeriesSelect = (item: any) => {
    setDetailsItem(item, 'series')
  }

  useEffect(() => {
    setCategories([])
    setSeries([])
    setSelectedCategory(null)
  }, [accountId])

  useEffect(() => {
    let cancelled = false
    const fetchCategories = async () => {
      if (!client) return
      setIsLoading(true)
      try {
        const cats = await client.getSeriesCategories()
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
        console.error('Failed to fetch series categories', error)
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
    const fetchSeries = async () => {
      if (!client || !selectedCategory) {
        setSeries([])
        return
      }
      setIsCategoryLoading(true)
      try {
        const streams = await client.getSeries(selectedCategory)
        if (!cancelled) setSeries(Array.isArray(streams) ? streams : [])
      } catch (error) {
        console.error('Failed to fetch series', error)
        if (!cancelled) setSeries([])
      } finally {
        if (!cancelled) setIsCategoryLoading(false)
      }
    }
    fetchSeries()
    return () => {
      cancelled = true
    }
  }, [client, selectedCategory])

  const filteredSeries = useMemo(() => {
    const filtered = series.filter((s) => {
      const matchesSearch = s.name.toLowerCase().includes(searchQuery.toLowerCase())
      return matchesSearch
    })
    return filterByLatin(filtered, latinOnly)
  }, [series, searchQuery, latinOnly])

  return (
    <div className="pb-20 pt-8">
      <div className="px-8 flex flex-col md:flex-row md:items-center justify-end gap-4">
        <div className="flex items-center space-x-4">
          <div className="flex items-center space-x-2 bg-white/5 border border-white/10 rounded-xl px-4 py-3">
            <Filter size={18} className="text-zinc-500" />
            <select
              className="bg-transparent border-none focus:ring-0 text-sm font-semibold outline-none cursor-pointer text-white"
              value={selectedCategory || ''}
              onChange={(e) => setSelectedCategory(e.target.value)}
            >
              {filteredCategoriesList.map((cat) => (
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

      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-20">
          <Loader2 className="w-12 h-12 text-theme animate-spin mb-4" />
          <p className="text-zinc-500 font-medium italic uppercase tracking-widest text-xs">
            Syncing series catalog...
          </p>
        </div>
      ) : isCategoryLoading ? (
        <div className="flex flex-col items-center justify-center py-20 animate-in fade-in duration-300">
          <Loader2 className="w-10 h-10 text-theme animate-spin mb-4" />
          <p className="text-zinc-500 font-bold uppercase tracking-[0.2em] text-[10px]">
            Retrieving seasonal data...
          </p>
        </div>
      ) : (
        <>
          {recentlyWatched.length > 0 && (
            <MovieRail
              title="Continue Watching"
              items={recentlyWatched.map((m) => ({
                id: (m as any).stream_id || (m as any).series_id,
                title: (m as any).name,
                image: (m as any).stream_icon || (m as any).cover,
                rating: (m as any).rating,
                year: (m as any).added,
                mediaType: 'tv' as const
              }))}
              onSelectItem={handleSeriesSelect}
            />
          )}

          <MovieGrid
            title="Available Series"
            items={filteredSeries.map((s) => ({
              id: s.series_id,
              title: s.name,
              image: s.cover,
              rating: s.rating,
              year: s.last_modified,
              mediaType: 'tv' as const
            }))}
            onSelectItem={handleSeriesSelect}
          />
        </>
      )}
    </div>
  )
}

export default SeriesPage
