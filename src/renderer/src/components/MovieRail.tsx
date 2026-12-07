import React from 'react'
import { motion } from 'framer-motion'
import { Star, Play, Trophy } from 'lucide-react'
import { useAppStore } from '../store/useAppStore'
import { lookupPoster } from '../api/tmdb'

export interface MovieItem {
  id: number
  title: string
  image: string
  rating?: string
  year?: string
  mediaType?: 'movie' | 'tv' | 'live'
}

interface MovieRailProps {
  title: string
  items: MovieItem[]
  onSelectItem?: (item: MovieItem) => void
}

export const MovieCard: React.FC<{ item: MovieItem; onSelect?: (item: MovieItem) => void }> = ({
  item,
  onSelect
}) => {
  const showPosterTitles = useAppStore((state) => state.showPosterTitles)
  const [imgSrc, setImgSrc] = React.useState(item.image)
  const [hasError, setHasError] = React.useState(!item.image)
  const [isLoaded, setIsLoaded] = React.useState(false)

  React.useEffect(() => {
    setImgSrc(item.image)
    setHasError(!item.image)
    setIsLoaded(false)
  }, [item.image, item.id])

  React.useEffect(() => {
    if (!item.title || item.mediaType === 'live') return
    let cancelled = false
    lookupPoster(item.title, item.mediaType === 'tv' ? 'tv' : 'movie').then((poster) => {
      if (cancelled || !poster) return
      setImgSrc(poster)
      setHasError(false)
      setIsLoaded(false)
    })
    return () => {
      cancelled = true
    }
  }, [item.title, item.mediaType])

  const fallbackImage =
    'https://images.unsplash.com/photo-1594909122845-11baa439b7bf?q=80&w=500&auto=format&fit=crop'

  return (
    <motion.div
      className="w-full relative group cursor-pointer"
      whileHover={{ scale: 1.05 }}
      transition={{ type: 'spring', stiffness: 300, damping: 20 }}
      onClick={() => onSelect?.(item)}
    >
      <div className="aspect-[2/3] rounded-xl overflow-hidden border border-white/5 shadow-2xl bg-zinc-900 relative">
        {!isLoaded && !hasError && (
          <div className="absolute inset-0 bg-zinc-800 animate-pulse flex items-center justify-center">
            <div className="w-full h-full bg-gradient-to-r from-transparent via-white/5 to-transparent animate-shimmer" />
          </div>
        )}
        {!hasError ? (
          <img
            src={imgSrc}
            alt={item.title}
            loading="lazy"
            onLoad={() => setIsLoaded(true)}
            onError={() => {
              setImgSrc(fallbackImage)
              setHasError(true)
            }}
            className={`w-full h-full object-cover transition-all duration-700 ${isLoaded ? 'opacity-100 scale-100' : 'opacity-0 scale-110'}`}
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-zinc-800 to-zinc-950 flex flex-col items-center justify-center p-6 text-center">
            <Trophy size={40} className="text-zinc-700 mb-2 opacity-20" />
            <span className="text-[10px] font-black text-zinc-600 uppercase tracking-widest">
              {item.title}
            </span>
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-end p-4">
          <button className="bg-white text-black rounded-full p-3 self-center mb-4 translate-y-4 group-hover:translate-y-0 transition-transform shadow-xl">
            <Play fill="currentColor" size={24} />
          </button>
          <div className="space-y-1">
            <h4 className="font-bold text-sm line-clamp-1">{item.title}</h4>
            <div className="flex items-center justify-between text-[10px] text-zinc-300">
              <span className="flex items-center">
                <Star size={10} className="text-yellow-500 mr-1" fill="currentColor" />{' '}
                {item.rating || 'N/A'}
              </span>
              <span>{item.year}</span>
            </div>
          </div>
        </div>
      </div>
      {showPosterTitles && (
        <p className="mt-2 px-1 text-xs font-bold leading-tight text-white line-clamp-2" title={item.title}>
          {item.title}
        </p>
      )}
    </motion.div>
  )
}

const MovieRail: React.FC<MovieRailProps> = ({ title, items, onSelectItem }) => {
  return (
    <section className="py-6 space-y-4">
      <div className="flex items-center justify-between px-8">
        <h3 className="text-xl font-bold tracking-tight">{title}</h3>
        <button className="text-sm font-semibold text-zinc-500 hover:text-white transition-colors">
          View All
        </button>
      </div>
      <div className="flex space-x-6 overflow-x-auto px-8 no-scrollbar pb-6 scroll-smooth">
        {items.map((item) => (
          <div key={item.id} className="flex-none w-48">
            <MovieCard item={item} onSelect={onSelectItem} />
          </div>
        ))}
      </div>
    </section>
  )
}

export default MovieRail
