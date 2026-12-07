import { Category, LiveStream, Movie, Series, SessionData } from '../types/iptv'
import { request as platformRequest } from '../utils/platform'
import { mapIptvError } from '../utils/errorMapper'
import {
  asCatalogArray,
  inCategory,
  narrowToCategory,
  normalizeCategory,
  normalizeMovie,
  normalizeSeries
} from '../utils/catalog'

export class XStreamClient {
  private baseUrl: string
  private username: string
  private password: string
  private streamFormat: 'ts' | 'm3u8'
  private connectionName: string
  private allLive: LiveStream[] | null = null
  private allVod: Movie[] | null = null
  private allSeries: Series[] | null = null

  constructor(session: SessionData, streamFormat: 'ts' | 'm3u8' = 'ts') {
    this.connectionName = session.connectionName
    this.baseUrl = session.url.endsWith('/') ? session.url : `${session.url}/`
    this.username = session.username || ''
    this.password = session.password || ''
    this.streamFormat = streamFormat
  }

  private queue: (() => Promise<any>)[] = []
  private activeRequests = 0
  private maxConcurrency = 3 // Allowed slight parallel to avoid sync deadlocks

  private async request(action?: string, extraParams: Record<string, any> = {}): Promise<any> {
    console.log(`[XStreamClient] Queueing ${action || 'auth'}...`)
    return new Promise((resolve, reject) => {
      const task = async () => {
        this.activeRequests++
        try {
          const config = {
            method: 'GET',
            url: `${this.baseUrl}player_api.php`,
            params: {
              username: this.username,
              password: this.password,
              ...(action && { action }),
              ...extraParams
            }
          }

          // Use abstracted request to bypass CORS
          const result = await platformRequest(config)
          resolve(result.data)
        } catch (error: any) {
          reject(new Error(mapIptvError(error)))
        } finally {
          this.activeRequests--
          this.processQueue()
        }
      }

      this.queue.push(task)
      this.processQueue()
    })
  }

  private processQueue() {
    while (this.activeRequests < this.maxConcurrency && this.queue.length > 0) {
      const task = this.queue.shift()
      if (task) task()
    }
  }

  async authenticate(): Promise<SessionData> {
    const epgUrl = `${this.baseUrl}xmltv.php?username=${this.username}&password=${this.password}`
    console.log('[XStreamClient] EPG URL:', epgUrl)

    const data = await this.request()
    if (!data || !data.user_info || data.user_info.auth === 0) {
      throw new Error('Authentication failed')
    }
    return {
      connectionName: this.connectionName,
      type: 'xtream',
      url: this.baseUrl,
      username: this.username,
      password: this.password,
      userInfo: data.user_info,
      serverInfo: data.server_info
    }
  }

  private categoryParams(categoryId?: string): Record<string, string> {
    if (categoryId === undefined || categoryId === null || categoryId === '') return {}
    return { category_id: String(categoryId) }
  }

  // Live TV
  async getLiveCategories(): Promise<Category[]> {
    const data = await this.request('get_live_categories')
    return asCatalogArray(data).map(normalizeCategory).filter((category) => category.category_id !== '')
  }

  private normalizeLive(stream: any): LiveStream {
    const categoryIds = Array.isArray(stream?.category_ids) ? stream.category_ids.map(String) : []
    return {
      ...stream,
      stream_id: Number(stream?.stream_id ?? 0),
      name: stream?.name || 'Untitled',
      category_id:
        stream?.category_id != null && stream.category_id !== ''
          ? String(stream.category_id)
          : categoryIds[0] || '',
      category_ids: categoryIds
    }
  }

  async getLiveStreams(categoryId?: string): Promise<LiveStream[]> {
    if (!categoryId) {
      const all = asCatalogArray(await this.request('get_live_streams')).map((stream) =>
        this.normalizeLive(stream)
      )
      this.allLive = all
      return all
    }

    const streams = asCatalogArray(
      await this.request('get_live_streams', this.categoryParams(categoryId))
    ).map((stream) => this.normalizeLive(stream))
    if (streams.length > 0) return narrowToCategory(streams, categoryId)

    if (!this.allLive) {
      this.allLive = asCatalogArray(await this.request('get_live_streams')).map((stream) =>
        this.normalizeLive(stream)
      )
    }
    return this.allLive.filter((stream) => inCategory(stream, categoryId))
  }

  // VOD (Movies)
  async getVodCategories(): Promise<Category[]> {
    const data = await this.request('get_vod_categories')
    return asCatalogArray(data).map(normalizeCategory).filter((category) => category.category_id !== '')
  }

  async getVodStreams(categoryId?: string): Promise<Movie[]> {
    if (!categoryId) {
      const all = asCatalogArray(await this.request('get_vod_streams')).map(normalizeMovie)
      this.allVod = all
      return all
    }

    const filtered = asCatalogArray(
      await this.request('get_vod_streams', this.categoryParams(categoryId))
    ).map(normalizeMovie)
    if (filtered.length > 0) return narrowToCategory(filtered, categoryId)

    if (!this.allVod) {
      this.allVod = asCatalogArray(await this.request('get_vod_streams')).map(normalizeMovie)
    }
    return this.allVod.filter((movie) => inCategory(movie, categoryId))
  }

  async getMovieInfo(streamId: number): Promise<any> {
    return this.request('get_vod_info', { vod_id: streamId })
  }

  // Series (TV Shows)
  async getSeriesCategories(): Promise<Category[]> {
    const data = await this.request('get_series_categories')
    return asCatalogArray(data).map(normalizeCategory).filter((category) => category.category_id !== '')
  }

  async getSeries(categoryId?: string): Promise<Series[]> {
    if (!categoryId) {
      const all = asCatalogArray(await this.request('get_series')).map(normalizeSeries)
      this.allSeries = all
      return all
    }

    const filtered = asCatalogArray(
      await this.request('get_series', this.categoryParams(categoryId))
    ).map(normalizeSeries)
    if (filtered.length > 0) return narrowToCategory(filtered, categoryId)

    if (!this.allSeries) {
      this.allSeries = asCatalogArray(await this.request('get_series')).map(normalizeSeries)
    }
    return this.allSeries.filter((show) => inCategory(show, categoryId))
  }

  async getSeriesInfo(seriesId: number): Promise<any> {
    return this.request('get_series_info', { series_id: seriesId })
  }

  async getShortEPG(streamId: number): Promise<any> {
    const data = await this.request('get_short_epg', { stream_id: streamId })

    // Some providers base64 encode EPG titles/descriptions
    if (data?.epg_listings && Array.isArray(data.epg_listings)) {
      data.epg_listings = data.epg_listings.map((item: any) => ({
        ...item,
        title: this.decodeIfBase64(item.title),
        description: this.decodeIfBase64(item.description)
      }))
    }

    return data
  }

  private decodeIfBase64(text: string | null | undefined): string {
    if (!text || typeof text !== 'string') return text || ''

    // Common heuristic for base64:
    // - Length is multiple of 4
    // - Only contains valid base64 chars
    const base64Regex = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/

    if (text.length > 4 && base64Regex.test(text)) {
      try {
        const decoded = atob(text)
        // Only return if it contains printable characters and looks like words
        if (/^[\x20-\x7E\s\u00A0-\u00FF]*$/.test(decoded)) {
          return decoded
        }
      } catch (e) {
        // Not actually base64
      }
    }
    return text
  }

  private cleanTitle(title: string): string {
    const cleaned = title
      // 1. Remove leading service/server tags (e.g., "VP -", "4K-TOP -", "NOVA -", "VP:")
      .replace(/^[A-Z0-9_-]+(?:\s*-\s*|\s+-\s*|\s*:\s*)/i, '')
      // 2. Remove common tags anywhere in the string
      .replace(/\[[^\]]*\]|\([^\)]*\)/g, '') // Remove [Tags] and (Years)
      .replace(/4K-TOP|4K|UHD|HD|FHD|1080P|720P|HEVC|H265|x264|MULTI|DTS|DD5.1|BLURAY|REMUX/gi, '')
      // 3. Remove year patterns like 2024 or (2024)
      .replace(/\d{4}$/, '')
      // 4. Clean up separators and whitespace
      .replace(/ - | \/ | -|:/g, ' ')
      .replace(/\s\s+/g, ' ')
      .trim()

    // Fallback if cleaning removed everything or made it too short
    return cleaned.length < 2 ? title.trim() : cleaned
  }

  // TMDB API Integration
  async getTmdbData(
    imdbId: string,
    rawTitle?: string,
    preferredType: 'movie' | 'tv' = 'movie'
  ): Promise<any> {
    try {
      const apiKey = '206397f2a577368bcedeada23c2aee17'

      let basicInfo = null
      let mediaType: 'movie' | 'tv' = preferredType

      // Helper for IPC fetch
      const ipcFetch = async (url: string) => {
        const res = await platformRequest({
          method: 'GET',
          url
        })
        return res.data
      }

      // Step 1: Try finding by IMDB ID first
      if (imdbId) {
        const findData = await ipcFetch(
          `https://api.themoviedb.org/3/find/${imdbId}?api_key=${apiKey}&external_source=imdb_id`
        )
        if (findData) {
          basicInfo = findData.movie_results?.[0] || findData.tv_results?.[0]
          mediaType = findData.movie_results?.length > 0 ? 'movie' : 'tv'
        }
      }

      // Step 2: Fallback to Search if find failed or if IMDB ID wasn't provided
      if (!basicInfo && rawTitle) {
        const cleanedTitle = this.cleanTitle(rawTitle)
        // Use movie or tv specific search based on preferredType
        const searchPath = preferredType === 'movie' ? 'search/movie' : 'search/tv'
        const searchData = await ipcFetch(
          `https://api.themoviedb.org/3/${searchPath}?api_key=${apiKey}&query=${encodeURIComponent(cleanedTitle)}`
        )

        if (searchData && searchData.results?.length > 0) {
          basicInfo = searchData.results[0]
          mediaType = preferredType
        } else if (preferredType === 'movie') {
          // One more try with multi-search if movie search failed
          const multiData = await ipcFetch(
            `https://api.themoviedb.org/3/search/multi?api_key=${apiKey}&query=${encodeURIComponent(cleanedTitle)}`
          )
          basicInfo = (multiData?.results as any[])?.find((r: any) => r.media_type !== 'person')
          if (basicInfo) mediaType = (basicInfo as any).media_type === 'tv' ? 'tv' : 'movie'
        }
      }

      if (!basicInfo) return null
      const tmdbId = (basicInfo as any).id

      // Step 3: Get full details with videos and credits
      const details = await ipcFetch(
        `https://api.themoviedb.org/3/${mediaType}/${tmdbId}?api_key=${apiKey}&append_to_response=videos,credits`
      )
      if (!details) return null

      const videos = (details.videos?.results as any[]) || []
      const trailer =
        videos.find(
          (v: any) => v.type === 'Trailer' && v.site === 'YouTube' && v.name?.includes('Official')
        ) ||
        videos.find((v: any) => v.type === 'Trailer' && v.site === 'YouTube') ||
        videos.find((v: any) => v.type === 'Teaser' && v.site === 'YouTube') ||
        videos.find((v: any) => v.site === 'YouTube')

      return {
        tmdb_id: tmdbId,
        media_type: mediaType,
        rating: details.vote_average?.toFixed(1),
        description: details.overview,
        backdrop: details.backdrop_path
          ? `https://image.tmdb.org/t/p/original${details.backdrop_path}`
          : null,
        poster: details.poster_path
          ? `https://image.tmdb.org/t/p/w500${details.poster_path}`
          : null,
        genres: details.genres?.map((g: any) => g.name) || [],
        release_date: details.release_date || details.first_air_date,
        runtime: details.runtime || (details.episode_run_time ? details.episode_run_time[0] : null),
        cast: (details.credits?.cast || []).slice(0, 8).map((c: any) => ({
          name: c.name,
          character: c.character,
          profile_path: c.profile_path ? `https://image.tmdb.org/t/p/w200${c.profile_path}` : null
        })),
        trailer_key: trailer?.key,
        tagline: details.tagline
      }
    } catch (error) {
      console.error('Failed to fetch TMDB data', error)
      return null
    }
  }

  // Helpers
  // Movies use mp4/mkv extensions, not ts
  getStreamUrl(streamId: number): string {
    const ext = this.streamFormat === 'm3u8' ? 'm3u8' : 'mp4'
    return `${this.baseUrl}movie/${this.username}/${this.password}/${streamId}.${ext}`
  }

  // Live streams use ts extension
  getLiveStreamUrl(streamId: number): string {
    const ext = this.streamFormat === 'm3u8' ? 'm3u8' : 'ts'
    return `${this.baseUrl}live/${this.username}/${this.password}/${streamId}.${ext}`
  }

  // Series episodes use mp4/mkv extensions, not ts
  getSeriesStreamUrl(streamId: number): string {
    const ext = this.streamFormat === 'm3u8' ? 'm3u8' : 'mp4'
    return `${this.baseUrl}series/${this.username}/${this.password}/${streamId}.${ext}`
  }
}
