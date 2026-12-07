import type { Category, LiveStream, Movie, Series } from '../types/iptv'

export interface M3UEpisode {
  id: number
  title: string
  season: number
  episode_num: number
  container_extension: string
  direct_source: string
}

export interface M3USeriesDetail {
  seasons: { season_number: number; name: string }[]
  episodes: Record<string, M3UEpisode[]>
  info: {
    name: string
    cover: string
    plot: string
    genre: string
  }
}

export interface ParsedM3U {
  live: LiveStream[]
  vod: Movie[]
  series: Series[]
  categories: { live: Category[]; vod: Category[]; series: Category[] }
  movieUrls: Map<number, string>
  episodeUrls: Map<number, string>
  seriesDetails: Map<number, M3USeriesDetail>
}

type Kind = 'live' | 'vod' | 'series'

function extensionOf(url: string): string {
  const clean = url.split('?')[0]
  const match = clean.match(/\.([a-z0-9]{2,4})$/i)
  return match ? match[1].toLowerCase() : 'mp4'
}

function parseEpisodeTitle(name: string): { show: string; season: number; episode: number; title: string } | null {
  const patterns = [
    /^(.*?)[\s._-]+S(\d{1,2})[\s._-]*E(\d{1,3})[\s._-]*(.*)$/i,
    /^(.*?)[\s._-]+(\d{1,2})x(\d{2,3})[\s._-]*(.*)$/i,
    /^(.*?)[\s._-]+Season[\s._-]*(\d{1,2})[\s._-]*Episode[\s._-]*(\d{1,3})[\s._-]*(.*)$/i
  ]

  for (const pattern of patterns) {
    const match = name.match(pattern)
    if (!match) continue
    const show = match[1].replace(/[._]+/g, ' ').replace(/\s+/g, ' ').trim()
    const episode = parseInt(match[3], 10)
    const title = (match[4] || '').replace(/^[\s._:-]+/, '').trim()
    return {
      show: show || name.trim(),
      season: parseInt(match[2], 10) || 1,
      episode: episode || 1,
      title: title || `Episode ${episode || 1}`
    }
  }

  return null
}

function isLiveUrl(url: string): boolean {
  const path = url.toLowerCase()
  if (path.includes('/live/')) return true
  const ext = extensionOf(url)
  return ext === 'ts' || ext === 'm3u8' || ext === 'mpd'
}

function classify(url: string, group: string, name: string): Kind {
  const path = url.toLowerCase()
  if (path.includes('/series/')) return 'series'
  if (path.includes('/movie/') || path.includes('/vod/')) return 'vod'
  if (isLiveUrl(url)) return 'live'
  if (/\bS\d{1,2}[\s._-]*E\d{1,3}\b/i.test(name)) return 'series'

  const ext = extensionOf(url)
  if (['mp4', 'mkv', 'avi', 'mov', 'm4v', 'wmv'].includes(ext)) return 'vod'

  const groupName = group.toLowerCase()
  const liveGroup = /\b(channel|channels|live|tv)\b/.test(groupName)
  if (!liveGroup && /\b(series|tv\s*shows?)\b/.test(groupName)) return 'series'
  if (!liveGroup && /\b(movies?|films?|cinema)\b/.test(groupName)) return 'vod'
  return 'live'
}

function categoriesFrom(ids: Map<string, string>): Category[] {
  return Array.from(ids.entries()).map(([category_id, category_name]) => ({
    category_id,
    category_name,
    parent_id: 0
  }))
}

export function parseM3U(content: string): ParsedM3U {
  if (!content.includes('#EXTM3U')) {
    throw new Error('Invalid M3U format: Missing #EXTM3U header')
  }

  const lines = content.split(/\r?\n/)
  const live: LiveStream[] = []
  const vod: Movie[] = []
  const movieUrls = new Map<number, string>()
  const episodeUrls = new Map<number, string>()
  const liveGroups = new Map<string, string>()
  const vodGroups = new Map<string, string>()
  const seriesGroups = new Map<string, string>()

  const seriesMap = new Map<
    string,
    {
      series: Series
      episodes: M3UEpisode[]
      nextEpisode: number
    }
  >()

  let current: { name: string; group: string; icon: string } | null = null
  let nextLiveId = 1
  let nextMovieId = 1
  let nextSeriesId = 1
  let nextEpisodeId = 1

  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line) continue

    if (line.startsWith('#EXTINF:')) {
      const name = (line.split(',').pop() || 'Unknown').trim()
      const groupMatch = line.match(/group-title="([^"]+)"/)
      const iconMatch = line.match(/tvg-logo="([^"]+)"/)
      const group = groupMatch?.[1]?.trim() || 'Uncategorized'
      current = {
        name: name || 'Unknown',
        group,
        icon: iconMatch?.[1] || ''
      }
      continue
    }

    if (!line.startsWith('http') || !current) continue

    const kind = classify(line, current.group, current.name)

    if (kind === 'vod') {
      const streamId = nextMovieId++
      vodGroups.set(current.group, current.group)
      movieUrls.set(streamId, line)
      vod.push({
        num: streamId,
        name: current.name,
        stream_type: 'movie',
        stream_id: streamId,
        stream_icon: current.icon,
        rating: '',
        rating_5based: 0,
        added: '',
        category_id: current.group,
        container_extension: extensionOf(line),
        custom_sid: '',
        direct_source: line
      })
    } else if (kind === 'series') {
      const parsed = parseEpisodeTitle(current.name)
      const show = parsed?.show || current.name
      const key = `${current.group}::${show}`.toLowerCase()
      let record = seriesMap.get(key)
      if (!record) {
        const seriesId = nextSeriesId++
        seriesGroups.set(current.group, current.group)
        record = {
          series: {
            num: seriesId,
            name: show,
            series_id: seriesId,
            cover: current.icon,
            plot: '',
            cast: '',
            director: '',
            genre: current.group,
            releaseDate: '',
            last_modified: '',
            rating: '',
            rating_5based: 0,
            backdrop_path: [],
            youtube_trailer: '',
            episode_run_time: '',
            category_id: current.group
          },
          episodes: [],
          nextEpisode: 1
        }
        seriesMap.set(key, record)
      } else if (!record.series.cover && current.icon) {
        record.series.cover = current.icon
      }

      const episodeNum = parsed?.episode || record.nextEpisode
      const episodeId = nextEpisodeId++
      const episode: M3UEpisode = {
        id: episodeId,
        title: parsed?.title || current.name,
        season: parsed?.season || 1,
        episode_num: episodeNum,
        container_extension: extensionOf(line),
        direct_source: line
      }
      record.episodes.push(episode)
      record.nextEpisode = Math.max(record.nextEpisode, episodeNum + 1)
      episodeUrls.set(episodeId, line)
    } else {
      const streamId = nextLiveId++
      liveGroups.set(current.group, current.group)
      live.push({
        num: streamId,
        name: current.name,
        stream_type: 'live',
        stream_id: streamId,
        stream_icon: current.icon,
        epg_channel_id: '',
        added: '',
        category_id: current.group,
        custom_sid: '',
        tv_archive: 0,
        direct_source: line,
        tv_archive_duration: 0
      })
    }

    current = null
  }

  const series = Array.from(seriesMap.values()).map((record) => record.series)
  const seriesDetails = new Map<number, M3USeriesDetail>()
  for (const record of seriesMap.values()) {
    const bySeason = new Map<number, M3UEpisode[]>()
    for (const episode of record.episodes) {
      const list = bySeason.get(episode.season) || []
      list.push(episode)
      bySeason.set(episode.season, list)
    }
    const seasonNumbers = Array.from(bySeason.keys()).sort((a, b) => a - b)
    const episodes: Record<string, M3UEpisode[]> = {}
    for (const season of seasonNumbers) {
      episodes[String(season)] = (bySeason.get(season) || []).sort((a, b) => a.episode_num - b.episode_num)
    }
    seriesDetails.set(record.series.series_id, {
      seasons: seasonNumbers.map((season) => ({ season_number: season, name: `Season ${season}` })),
      episodes,
      info: {
        name: record.series.name,
        cover: record.series.cover,
        plot: record.series.plot,
        genre: record.series.genre
      }
    })
  }

  return {
    live,
    vod,
    series,
    categories: {
      live: categoriesFrom(liveGroups),
      vod: categoriesFrom(vodGroups),
      series: categoriesFrom(seriesGroups)
    },
    movieUrls,
    episodeUrls,
    seriesDetails
  }
}
