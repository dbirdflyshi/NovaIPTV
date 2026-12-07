import { request as platformRequest } from '../utils/platform'
import { parseMediaTitle, scoreTitleMatch } from '../utils/titleParser'

const API_KEY = '206397f2a577368bcedeada23c2aee17'
const posterCache = new Map<string, string | null>()
const posterRequests = new Map<string, Promise<string | null>>()

let activeLookups = 0
const lookupQueue: Array<() => void> = []

function scheduleLookup<T>(work: () => Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const start = () => {
      activeLookups++
      work()
        .then(resolve, reject)
        .finally(() => {
          activeLookups--
          lookupQueue.shift()?.()
        })
    }
    if (activeLookups < 3) start()
    else lookupQueue.push(start)
  })
}

interface TmdbHit {
  id: number
  mediaType: 'movie' | 'tv'
  title: string
  posterPath: string | null
  year?: string
}

async function tmdbGet(url: string): Promise<any> {
  const response = await platformRequest({ method: 'GET', url })
  return response.data
}

function resultTitle(result: any): string {
  return result?.title || result?.name || ''
}

function resultYear(result: any): string | undefined {
  const date = result?.release_date || result?.first_air_date || ''
  return typeof date === 'string' && date.length >= 4 ? date.slice(0, 4) : undefined
}

async function searchType(
  mediaType: 'movie' | 'tv',
  query: string,
  year?: string
): Promise<TmdbHit | null> {
  const params = new URLSearchParams({
    api_key: API_KEY,
    query
  })
  if (year) params.set(mediaType === 'movie' ? 'year' : 'first_air_date_year', year)

  const data = await tmdbGet(`https://api.themoviedb.org/3/search/${mediaType}?${params.toString()}`)
  const results = Array.isArray(data?.results) ? data.results : []

  let best: { score: number; result: any } | null = null
  for (const result of results) {
    const score = scoreTitleMatch(query, resultTitle(result), year, resultYear(result))
    if (score >= 60 && (!best || score > best.score)) best = { score, result }
  }
  if (!best) return null

  return {
    id: best.result.id,
    mediaType,
    title: resultTitle(best.result),
    posterPath: best.result.poster_path || null,
    year: resultYear(best.result)
  }
}

async function findTmdbTitleNow(
  rawTitle: string,
  preferredType: 'movie' | 'tv' = 'movie'
): Promise<TmdbHit | null> {
  const parsed = parseMediaTitle(rawTitle)
  if (!parsed.query) return null

  const other: 'movie' | 'tv' = preferredType === 'movie' ? 'tv' : 'movie'
  const attempts: Array<{ type: 'movie' | 'tv'; query: string; year?: string }> = [
    { type: preferredType, query: parsed.query, year: parsed.year },
    { type: preferredType, query: parsed.query }
  ]
  if (parsed.query.split(' ').length > 4) {
    attempts.push({
      type: preferredType,
      query: parsed.query.split(' ').slice(0, 4).join(' '),
      year: parsed.year
    })
  }
  attempts.push({ type: other, query: parsed.query, year: parsed.year })

  const seen = new Set<string>()
  for (const attempt of attempts) {
    const key = `${attempt.type}|${attempt.query}|${attempt.year || ''}`
    if (seen.has(key) || !attempt.query) continue
    seen.add(key)
    try {
      const hit = await searchType(attempt.type, attempt.query, attempt.year)
      if (hit) return hit
    } catch (error) {
      console.error('[TMDB] Search failed', attempt, error)
    }
  }

  return null
}

export function findTmdbTitle(
  rawTitle: string,
  preferredType: 'movie' | 'tv' = 'movie'
): Promise<TmdbHit | null> {
  return scheduleLookup(() => findTmdbTitleNow(rawTitle, preferredType))
}

export async function lookupPoster(
  rawTitle: string,
  preferredType: 'movie' | 'tv' = 'movie'
): Promise<string | null> {
  const cacheKey = `${preferredType}|${rawTitle}`
  if (posterCache.has(cacheKey)) return posterCache.get(cacheKey) || null
  const existing = posterRequests.get(cacheKey)
  if (existing) return existing

  const request = findTmdbTitle(rawTitle, preferredType)
    .then((hit) => {
      const poster = hit?.posterPath ? `https://image.tmdb.org/t/p/w500${hit.posterPath}` : null
      posterCache.set(cacheKey, poster)
      posterRequests.delete(cacheKey)
      return poster
    })
    .catch((error) => {
      console.error('[TMDB] Poster lookup failed', error)
      posterCache.set(cacheKey, null)
      posterRequests.delete(cacheKey)
      return null
    })

  posterRequests.set(cacheKey, request)
  return request
}

export async function fetchTmdbDetails(
  imdbId: string | undefined,
  rawTitle: string | undefined,
  preferredType: 'movie' | 'tv' = 'movie'
): Promise<any> {
  try {
    let basicInfo: any = null
    let mediaType: 'movie' | 'tv' = preferredType

    if (imdbId) {
      const findData = await tmdbGet(
        `https://api.themoviedb.org/3/find/${imdbId}?api_key=${API_KEY}&external_source=imdb_id`
      )
      basicInfo = findData?.movie_results?.[0] || findData?.tv_results?.[0]
      if (basicInfo) mediaType = findData?.movie_results?.length > 0 ? 'movie' : 'tv'
    }

    if (!basicInfo && rawTitle) {
      const hit = await findTmdbTitle(rawTitle, preferredType)
      if (hit) {
        basicInfo = { id: hit.id }
        mediaType = hit.mediaType
      }
    }

    if (!basicInfo) return null
    const tmdbId = basicInfo.id
    const details = await tmdbGet(
      `https://api.themoviedb.org/3/${mediaType}/${tmdbId}?api_key=${API_KEY}&append_to_response=videos,credits`
    )
    if (!details) return null

    const videos = (details.videos?.results as any[]) || []
    const trailer =
      videos.find((video) => video.type === 'Trailer' && video.site === 'YouTube' && video.name?.includes('Official')) ||
      videos.find((video) => video.type === 'Trailer' && video.site === 'YouTube') ||
      videos.find((video) => video.type === 'Teaser' && video.site === 'YouTube') ||
      videos.find((video) => video.site === 'YouTube')

    return {
      tmdb_id: tmdbId,
      media_type: mediaType,
      rating: details.vote_average?.toFixed(1),
      description: details.overview,
      backdrop: details.backdrop_path ? `https://image.tmdb.org/t/p/original${details.backdrop_path}` : null,
      poster: details.poster_path ? `https://image.tmdb.org/t/p/w500${details.poster_path}` : null,
      genres: details.genres?.map((genre: any) => genre.name) || [],
      release_date: details.release_date || details.first_air_date,
      runtime: details.runtime || (details.episode_run_time ? details.episode_run_time[0] : null),
      cast: (details.credits?.cast || []).slice(0, 8).map((person: any) => ({
        name: person.name,
        character: person.character,
        profile_path: person.profile_path ? `https://image.tmdb.org/t/p/w200${person.profile_path}` : null
      })),
      trailer_key: trailer?.key,
      tagline: details.tagline
    }
  } catch (error) {
    console.error('Failed to fetch TMDB data', error)
    return null
  }
}
